import { breakChain, chargeChain } from './chain.js';
import { applyRebuildBonus } from './rebuild.js';
import { impactDamage } from './tuning.js';
import { chargeTank } from './rally.js';
import { shipAt, NAV, PLAYER_Z, profileAtTime, clamp } from './route.js';
import { cityNamed, sceneForStage } from './itinerary.js';
import { roadLink, roadTime } from './road-links.js';
import { exitTime } from './drive-network.js';

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
const rng = random(0x6a19e7);
const scheduledTraffic = [];
for (
  let passTime = 5.4, id = 0;
  passTime < 630;
  id++, passTime += 1.35 + rng() * 0.55
) {
  if (
    Math.max(shipAt(passTime - 1.5), shipAt(passTime), shipAt(passTime + 1.5)) >
    0.01
  )
    continue;
  scheduledTraffic.push({
    id,
    passTime,
    lane: Math.floor(rng() * 3) - 1,
    kind: Math.floor(rng() * 6),
    relative: 110 + rng() * 45,
  });
}
// Leave room to steer at each junction without reshuffling traffic farther on.
const ferryApproach = cityNamed('KAGOSHIMA').start;
export const TRAFFIC = scheduledTraffic.filter(
  (car) =>
    (car.passTime < ferryApproach || car.lane !== 0) &&
    !NAV.FORKS.some((fork) => Math.abs(car.passTime - fork.time) < 3.5),
);
const widths = [49, 50, 55, 52, 54, 52],
  byId = new Map(TRAFFIC.map((car) => [car.id, car]));
export const CONTACT_DEPTH = 4.8;
export const IMPACT_GRACE = 0.55;
const FOLLOW_GAP = CONTACT_DEPTH * 2;
const EXCHANGE_GAP = FOLLOW_GAP * 2;
// Ease through the full closing-speed range (110–155) in half a road second.
const RATE_CHANGE = 90;
const HORIZON = 1800;
const PASS_Z = 22;

// The slowest approach covers 110 depth units per second. Include displaced
// vehicles even after they have left their original time window.
const horizonSeconds = Math.ceil(HORIZON / 110);
const windows = Array.from({ length: 630 }, (_, second) =>
  TRAFFIC.filter(
    (car) =>
      car.passTime >= second - 3 && car.passTime < second + 1 + horizonSeconds,
  ),
);
function nearby(t, bodies) {
  const scheduled = windows[Math.floor(t)] ?? TRAFFIC;
  if (!bodies?.size) return scheduled;
  let cars = scheduled;
  for (const id of bodies.keys()) {
    const car = byId.get(id);
    if (!car || scheduled.includes(car)) continue;
    if (cars === scheduled) cars = scheduled.slice();
    cars.push(car);
  }
  return cars;
}

const trafficLinks = new WeakMap();
function scheduledDepth(car, t, link) {
  return (
    PASS_Z + car.relative * (roadTime(car.passTime, link) - roadTime(t, link))
  );
}

function trafficDepth(car, t, bodies, offset = 0) {
  const link = trafficLinks.get(bodies);
  // A different chapter can reuse this clock. Vehicles on the discarded
  // road must not collide with the player during the handoff.
  if (
    link &&
    (link.inbound
      ? car.passTime < link.start
      : (link.crossing || link.next.start !== link.start) &&
        car.passTime >= link.start)
  )
    return Infinity;
  return scheduledDepth(car, t, link) + offset;
}
export function trafficPosition(o, t, bodies) {
  const body = bodies?.get(o.id);
  return {
    ...o,
    relative: body?.relative ?? o.relative,
    lane: o.lane + (body?.lateral || 0),
    z: trafficDepth(o, t, bodies, body?.depth),
    impact: body?.impact || 0,
    braking: body?.braking > 0,
    yaw: clamp((body?.velocity || 0) * 0.07, -0.18, 0.18),
    hidden: body?.hidden || false,
  };
}
export function trafficAt(t, bodies) {
  if (t >= 630) return [];
  const visible = [];
  for (const car of nearby(t, bodies)) {
    const body = bodies?.get(car.id);
    if (body?.hidden) continue;
    const z = trafficDepth(car, t, bodies, body?.depth);
    if (z > 10 && z < HORIZON) visible.push(trafficPosition(car, t, bodies));
  }
  return visible;
}

// Cars beyond a junction belong to the same road as its scenery. Their
// closing speed stays unchanged when the next stage uses a different clock.
export function trafficOnRoad(t, bodies, scene, next) {
  const visible = trafficAt(t, bodies);
  const link = trafficLinks.get(bodies);
  if (link?.crossing || !next || scene.end === next.start) return visible;
  const arrival = next.start - (roadTime(scene.end, link) - roadTime(t, link));
  const ahead = trafficAt(arrival).filter((car) => car.passTime >= next.start);
  return visible.filter((car) => car.passTime < scene.end).concat(ahead);
}

// Integrate the ramp and any remaining time at cruise. Passing cues and
// the simulation use the same motion, even midway through a speed exchange.
function closingDistance(car, body, time) {
  const speed = body?.relative ?? car.relative;
  const target = body?.targetRelative ?? speed;
  if (speed === target || time <= 0) return speed * time;
  const ramp = Math.min(time, Math.abs(target - speed) / RATE_CHANGE);
  return (
    speed * ramp +
    Math.sign(target - speed) * RATE_CHANGE * ramp * ramp * 0.5 +
    target * (time - ramp)
  );
}

export function trafficNearTime(run, car, time, margin) {
  const body = run.traffic.get(car.id);
  const link = trafficLinks.get(run.traffic);
  const ahead = roadTime(time, link) - roadTime(run.progress, link);
  const depth =
    trafficDepth(car, run.progress, run.traffic, body?.depth) - PASS_Z;
  return (
    depth > closingDistance(car, body, ahead - margin) &&
    depth < closingDistance(car, body, ahead + margin)
  );
}

export function passingLaneClear(run, lane, lookahead, depth = 0) {
  if (run.progress >= 630) return true;
  // Depth covers a fixed gap to a rival. Lookahead covers travel during a pass.
  const until = run.progress + lookahead + depth / 110 + 1;
  const cars =
    until - run.progress > horizonSeconds
      ? TRAFFIC
      : nearby(run.progress, run.traffic);
  for (const car of cars) {
    const p = trafficPosition(car, run.progress, run.traffic);
    const body = run.traffic.get(car.id);
    if (
      !p.hidden &&
      Math.abs(p.lane - lane) < 0.8 &&
      p.z > PLAYER_Z - CONTACT_DEPTH * 2 &&
      p.z <
        PLAYER_Z +
          CONTACT_DEPTH +
          depth +
          (body?.approach != null
            ? body.approach * lookahead
            : closingDistance(car, body, lookahead))
    )
      return false;
  }
  return true;
}
export function contactWidth(carWidth, roadWidth) {
  return ((56 / (22 / PLAYER_Z) + carWidth) * 0.75) / roadWidth;
}
function bodyFor(run, id) {
  if (!run.traffic.has(id))
    run.traffic.set(id, {
      lateral: 0,
      velocity: 0,
      depth: 0,
      push: 0,
      impact: 0,
      cooldown: 0,
    });
  return run.traffic.get(id);
}
// Different roads share the same clock, so clear only this drive's approach.
// Apply the same visibility flag to rendering, collisions and passing cues.
const trafficRoad = new WeakMap();
export function prepareTraffic(run, previous = run.progress) {
  const scene = sceneForStage(run.checkpoint, run.routeChoices);
  const link = roadLink(run, scene);
  const oldLink = trafficLinks.get(run.traffic);
  if (
    link !== oldLink &&
    previous < run.progress &&
    trafficRoad.has(run.traffic)
  ) {
    // Keep the whole visible group in order when the same road gains
    // bridge time. Unseen traffic can still use the new schedule.
    if (
      link &&
      !link.inbound &&
      !link.crossing &&
      link.next.start === link.start
    )
      for (const car of trafficAt(previous, run.traffic)) bodyFor(run, car.id);
    for (const [id, body] of run.traffic) {
      const car = byId.get(id);
      if (car && !body.hidden)
        body.depth +=
          scheduledDepth(car, previous, oldLink) -
          scheduledDepth(car, previous, link);
    }
  }
  trafficLinks.set(run.traffic, link);
  if (scene && trafficRoad.get(run.traffic) !== scene) {
    trafficRoad.set(run.traffic, scene);
    const gate = exitTime(run, scene);
    if (gate !== undefined)
      for (const car of TRAFFIC)
        if (Math.abs(car.passTime - gate) < 2)
          bodyFor(run, car.id).hidden = true;
  }
}
export function advanceTraffic(run, dt, previous = run.progress) {
  prepareTraffic(run, previous);
  const link = trafficLinks.get(run.traffic);
  const travel = roadTime(run.progress, link) - roadTime(previous, link);
  for (const [id, b] of run.traffic) {
    const car = byId.get(id);
    if (
      !car ||
      // Keep an early pass displaced until its scheduled body is gone too.
      trafficDepth(car, run.progress, run.traffic, Math.max(0, b.depth)) <
        -120 ||
      run.progress >= 630
    ) {
      run.traffic.delete(id);
      continue;
    }
    if (b.hidden) continue;
    b.approach = undefined;
    b.lateral += (b.velocity * (1 - Math.exp(-1.8 * dt))) / 1.8;
    b.previousDepth = b.depth;
    if (b.targetRelative != null && travel > 0) {
      // Keep the shared schedule intact. Only this run accumulates the
      // difference between the original trajectory and the exchanged one.
      b.depth += car.relative * travel - closingDistance(car, b, travel);
      const limit = RATE_CHANGE * travel;
      b.relative += clamp(b.targetRelative - b.relative, -limit, limit);
    }
    b.depth += (b.push * (1 - Math.exp(-1.4 * dt))) / 1.4;
    b.velocity *= Math.exp(-1.8 * dt);
    b.push *= Math.exp(-1.4 * dt);
    b.impact = Math.max(0, b.impact - dt);
    b.cooldown = Math.max(0, b.cooldown - dt);
    b.braking = Math.max(0, (b.braking || 0) - dt);
    const lane = clamp(car.lane + b.lateral, -1.32, 1.32);
    if (lane !== car.lane + b.lateral) b.velocity = 0;
    b.lateral = lane - car.lane;
  }
  followTraffic(run, previous);
}

function previousZ(car, previous, bodies) {
  const body = bodies.get(car.id);
  return trafficDepth(
    car,
    previous,
    bodies,
    body?.previousDepth ?? body?.depth,
  );
}

function exchangeSpeeds(run, lead, rear) {
  const gap = lead.z - rear.z;
  if (gap > EXCHANGE_GAP || lead.relative <= rear.relative) return;
  const front = run.traffic.get(lead.id);
  const back = run.traffic.get(rear.id);
  if (front?.cooldown > 0 || back?.cooldown > 0) return;
  // A faster car closes on the player more slowly. Compare targets so
  // the same pair cannot trade back while their speeds are still changing.
  const leadTarget = front?.targetRelative ?? lead.relative;
  const rearTarget = back?.targetRelative ?? rear.relative;
  if (rearTarget < leadTarget) {
    const leader = bodyFor(run, lead.id);
    const follower = bodyFor(run, rear.id);
    leader.relative = lead.relative;
    follower.relative = rear.relative;
    leader.targetRelative = rearTarget;
    follower.targetRelative = leadTarget;
    follower.braking = 1;
  }
  // Cars can first enter view almost level in different lanes. Hold the
  // existing gap until the speeds cross, without registering a collision.
  const minimum = Math.min(FOLLOW_GAP, lead.before - rear.before);
  if (gap < minimum) {
    const follower = bodyFor(run, rear.id);
    follower.previousDepth ??= follower.depth;
    follower.depth += gap - minimum;
    rear.z = lead.z - minimum;
  }
}

function followTraffic(run, previous) {
  const cars = trafficAt(run.progress, run.traffic);
  if (cars.length < 2) return;
  // Resolve from front to back, in the order before this step. A ripple of
  // braking can reach several cars, including one pushed into another lane.
  for (const car of cars)
    car.before = previousZ(byId.get(car.id), previous, run.traffic);
  cars.sort((a, b) => b.before - a.before);
  for (let i = 1; i < cars.length; i++)
    exchangeSpeeds(run, cars[i - 1], cars[i]);
  const roadWidth = profileAtTime(run.progress, run.routeChoices).width;
  function separate(car, lead, pushed) {
    const gap = lead.z - car.z;
    if (gap >= FOLLOW_GAP) return;
    const width = ((widths[car.kind] + widths[lead.kind]) * 0.75) / roadWidth;
    if (Math.abs(lead.lane - car.lane) >= width) return;
    const moving = pushed ? lead : car;
    const body = bodyFor(run, moving.id);
    const shift = pushed ? FOLLOW_GAP - gap : gap - FOLLOW_GAP;
    body.previousDepth ??= body.depth;
    body.depth += shift;
    moving.z += shift;
    if (!pushed) {
      body.braking = Math.max(body.braking || 0, 0.25);
      body.approach = run.traffic.get(lead.id)?.approach ?? lead.relative;
    }
    if (gap < CONTACT_DEPTH) body.impact = 0.45;
  }
  let pushed = false;
  for (let i = 1; i < cars.length; i++) {
    if (run.traffic.get(cars[i].id)?.push > 0) {
      pushed = true;
      continue;
    }
    for (let j = i - 1; j >= 0; j--) separate(cars[i], cars[j], false);
  }
  // A car driven forward by an impact pushes the queue ahead of it. Never
  // bounce it straight back through the bumper that just struck it.
  if (pushed)
    for (let i = cars.length - 1; i > 0; i--)
      for (let j = i - 1; j >= 0; j--) separate(cars[i], cars[j], true);
}

// Use the same moving traffic bodies for both the player and the rival.
// A rear impact pushes the slower car ahead while it slides out of the lane.
export function resolveRivalTraffic(run, duel, z, roadWidth) {
  if (run.progress >= 630 || z < 10) return;
  for (const car of nearby(run.progress, run.traffic)) {
    const depth = trafficDepth(car, run.progress, run.traffic);
    if (Math.abs(depth - z) >= CONTACT_DEPTH && !run.traffic.has(car.id))
      continue;
    const p = trafficPosition(car, run.progress, run.traffic);
    const dz = p.z - z;
    if (p.hidden || Math.abs(dz) >= CONTACT_DEPTH) continue;
    const dx = p.lane - duel.lane;
    const width = ((duel.rival.width + widths[car.kind]) * 0.75) / roadWidth;
    if (Math.abs(dx) >= width) continue;
    const body = bodyFor(run, car.id);
    const away =
      Math.sign(dx) || -Math.sign(duel.lane) || (run.lane > 0 ? -1 : 1);
    const direction = Math.sign(p.lane) || (run.lane > 0 ? -1 : 1);
    const side =
      Math.abs(dx) > width * 0.5 && Math.abs(duel.lane + away * width) <= 1.32;
    const forward = Math.sign(dz) || 1;
    if (side) body.lateral = duel.lane + away * (width + 0.002) - car.lane;
    else body.depth += forward * (CONTACT_DEPTH - Math.abs(dz) + 0.02);
    if (body.cooldown > 0) continue;
    body.cooldown = IMPACT_GRACE;
    body.impact = 0.45;
    body.velocity = (side ? away : direction) * 1.2;
    body.push = (forward * p.relative * run.speed) / 340;
    duel.trafficHit = {
      at: run.elapsed,
      side: side ? away : 0,
      lane: side ? duel.lane : clamp(duel.lane - direction * 0.52, -1.32, 1.32),
    };
  }
}

/** Resolve solid footprints at the same depth and lane used by the renderer. */
export function resolveTraffic(run, previous) {
  let event = '';
  const roadWidth = profileAtTime(run.progress, run.routeChoices).width;
  for (const o of nearby(run.progress, run.traffic)) {
    if (o.passTime > run.progress + 3 && !run.traffic.has(o.id)) continue;
    const p = trafficPosition(o, run.progress, run.traffic);
    if (p.hidden) continue;
    const dx = run.lane - p.lane,
      dz = p.z - PLAYER_Z,
      halfWidth = contactWidth(widths[o.kind], roadWidth);
    if (Math.abs(dx) < halfWidth && Math.abs(dz) < CONTACT_DEPTH) {
      const b = bodyFor(run, o.id),
        side = Math.sign(dx) || Math.sign(o.lane) || (o.id % 2 ? 1 : -1),
        penetrationX = halfWidth - Math.abs(dx),
        penetrationZ = CONTACT_DEPTH - Math.abs(dz);
      if (penetrationX / halfWidth < penetrationZ / CONTACT_DEPTH) {
        run.lane += side * (penetrationX * 0.45 + 0.002);
        b.lateral -= side * (penetrationX * 0.55 + 0.002);
      } else {
        b.depth += (Math.sign(dz) || 1) * (penetrationZ + 0.02);
      }
      b.passed = true;
      breakChain(run);
      if (b.cooldown <= 0) {
        b.cooldown = IMPACT_GRACE;
        b.velocity -= side * 1.7;
        b.push += (Math.sign(dz) || 1) * p.relative * (run.speed / 340) * 0.8;
        b.impact = 0.45;
        run.velocity += side * 1.4;
        run.speed *= 0.45;
        run.combo = 0;
        run.resolved.add(o.id);
        if (run.invulnerable <= 0) {
          run.health = Math.max(
            0,
            run.health - impactDamage(18, run.build.armor),
          );
          run.invulnerable = IMPACT_GRACE;
          run.collision = 0.5;
          event = 'impact';
        }
      }
    }
    // Wait until the rear clears the other car before crediting a clean pass.
    const body = run.traffic.get(o.id);
    const before = previousZ(o, previous, run.traffic);
    if (
      !run.trial &&
      !body?.passed &&
      dz <= -CONTACT_DEPTH &&
      before > PLAYER_Z - CONTACT_DEPTH &&
      Math.abs(dx) >= halfWidth &&
      Math.abs(dx) <= 1.1
    ) {
      bodyFor(run, o.id).passed = true;
      if (Math.abs(run.lane) <= 1.32) {
        applyRebuildBonus(run, 'passTune');
        if (run.club) run.club.passes++;
        else if (run.japanLeg) run.japanLeg.passes++;
      }
      chargeChain(run, 'pass');
    }
    if (!run.resolved.has(o.id) && before >= PASS_Z && p.z <= PASS_Z) {
      run.resolved.add(o.id);
      if (Math.abs(dx) >= halfWidth && Math.abs(dx) < 0.95) {
        run.score += 75;
        if (run.tank?.tune === 'traffic') chargeTank(run.tank);
        if (!event) event = 'near';
      }
    }
  }
  return event;
}
export function clearRecoveryLane(run) {
  for (const o of TRAFFIC) {
    const p = trafficPosition(o, run.progress, run.traffic);
    if (Math.abs(p.z - PLAYER_Z) < 100) bodyFor(run, o.id).hidden = true;
  }
}
