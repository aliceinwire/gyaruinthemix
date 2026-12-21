import { controlAt } from './controls.js';
import { impactDamage } from './tuning.js';
import { clamp, NAV, PLAYER_Z, profileAtTime } from './route.js';
import {
  contactWidth,
  CONTACT_DEPTH,
  IMPACT_GRACE,
  passingLaneClear,
  resolveRivalTraffic,
} from './traffic.js';

import { RIVALS } from './rival-roster.js';
import { driveRival } from './rival-skills.js';

export { RIVALS };
export const TITLE_WINS = 3;

export function tourRivals(cityCount, preferred) {
  const invited = RIVALS.slice(0, 1 + cityCount);
  return { invited, preferred: invited.find((r) => r.id === preferred) };
}

// Rival positions use the stage clock; projection and bumper contact share this scale.
const DEPTH_PER_SECOND = 64;
const BUMPER = CONTACT_DEPTH / DEPTH_PER_SECOND;
const APPROACH = 1.55;
const APPROACH_DEPTH = 2.65;
const AYA_MOVE = 5;

function draftRange(duel) {
  // Leave room for a swipe already cued at the very edge of the draft.
  const base = duel.rival.id === 'miki' ? 1.65 : 2.2;
  const range = duel.notes ? base * 1.2 : base;
  return duel.phase === 'ready' ? range + 0.06 : range;
}

function movingToMiddle(run, duel, ahead = 0) {
  return (
    duel.rival.skill === 'merge' && run.progress + ahead - duel.start > AYA_MOVE
  );
}

function recoveringFromTraffic(run, duel) {
  return duel.trafficHit && run.elapsed - duel.trafficHit.at < 0.5;
}

export function rivalLine(run) {
  const { duel } = run;
  if (
    !duel.notes ||
    recoveringFromTraffic(run, duel) ||
    movingToMiddle(run, duel)
  )
    return null;
  const { id, lane } = duel.rival;
  if (Math.abs(duel.lane - lane) > 0.2) return null;
  return id + 'Line';
}

function approachOffset(age) {
  const u = clamp(age / APPROACH);
  return APPROACH_DEPTH * (1 - u) ** 2;
}

function rivalDepth(run, duel) {
  return PLAYER_Z + (duel.position - run.progress) * DEPTH_PER_SECOND;
}

function winPass(run, duel) {
  run.rivalVictory = {
    car: run.build.id,
    city: duel.city,
    id: duel.rival.id,
    slingshot: duel.phase === 'passing',
  };
  duel.phase = 'won';
  duel.ended = run.elapsed;
}

function rivalContact(run, duel, gap, width) {
  const dx = run.lane - duel.lane;
  if (Math.abs(gap) > BUMPER + 0.065 || Math.abs(dx) > width + 0.12)
    duel.touching = false;
  if (Math.abs(gap) >= BUMPER || Math.abs(dx) >= width) return false;

  const sideContact = Math.abs(dx) > width * 0.62;
  const side = Math.sign(dx) || -1;
  if (sideContact) run.lane = duel.lane + side * width;
  else duel.position = run.progress + (Math.sign(gap) || 1) * BUMPER;

  if (!duel.touching) {
    duel.touching = true;
    duel.charge = duel.burst = 0;
    duel.phase = sideContact ? 'scrape' : 'bumper';
    duel.impactAt = run.elapsed;
    duel.impactSide = sideContact ? side : 0;
    run.speed *= sideContact ? 0.83 : 0.62;
    if (sideContact) run.velocity = side * 0.65;
    run.combo = 0;
    if (run.invulnerable <= 0) {
      run.health = Math.max(
        0,
        run.health - impactDamage(sideContact ? 4 : 10, run.build.armor),
      );
      run.invulnerable = IMPACT_GRACE;
      run.collision = sideContact ? 0.16 : 0.28;
    }
  }
  return true;
}

function passOpen(run, duel, lane, width, lookahead) {
  // One swipe moves one lane. A clear far lane behind a blocked one won't do.
  return (
    Math.abs(lane) <= 1 &&
    Math.abs(lane - duel.draftLane) === 1 &&
    (duel.rival.id !== 'miki' || (duel.draftLane === 1 && lane === 0)) &&
    Math.abs(lane - duel.lane) >= width &&
    passingLaneClear(run, lane, lookahead)
  );
}

function passingDirection(run, duel, width, lookahead, preferred, pace) {
  // Keep a clear route stable while the player responds to the arrow.
  const first = preferred === 'left' ? -1 : 1;
  // From the middle, prefer a gap that stays open through the whole swipe.
  const margins = !preferred && duel.draftLane === 0 ? [0.45 * pace, 0] : [0];
  for (const margin of margins) {
    for (const side of [first, -first]) {
      if (passOpen(run, duel, duel.draftLane + side, width, lookahead + margin))
        return side < 0 ? 'left' : 'right';
    }
  }
  return null;
}

function race(run, duel, gap, pace, dt, roadWidth) {
  const preferred = duel.passDirection || duel.preview;
  duel.passDirection = duel.preview = null;
  const width = contactWidth(duel.rival.width, roadWidth);
  if (run.airborne) {
    // A ramp can carry an already charged pass over the other car.
    if (duel.phase !== 'passing' || duel.burst <= 0) {
      duel.charge = duel.burst = 0;
      duel.phase = 'chase';
    }
    if (gap <= -BUMPER && Math.abs(run.lane) <= 1.32) winPass(run, duel);
    return;
  }
  if (rivalContact(run, duel, gap, width)) return;
  if (duel.impactAt != null && run.elapsed - duel.impactAt < 0.7) return;
  const offset = duel.lane - run.lane;
  const miki = duel.rival.id === 'miki';
  if (
    gap <= -BUMPER &&
    Math.abs(offset) >= width &&
    Math.abs(run.lane) <= 1.32
  ) {
    winPass(run, duel);
    return;
  }
  if (duel.burst > 0) return;
  if (Math.abs(gap) < BUMPER && Math.abs(offset) >= width) {
    duel.charge = 0;
    duel.phase = 'alongside';
    return;
  }
  if (
    gap < BUMPER ||
    gap > draftRange(duel) ||
    run.speed < 230 ||
    (miki && offset < -0.53)
  ) {
    duel.charge = 0;
    duel.phase = 'chase';
    return;
  }
  const aligned = Math.abs(offset) < 0.4;
  const ready = duel.phase === 'ready';
  if (aligned) duel.draftLane = Math.round(run.lane);
  // Allow time to leave the slipstream when first offering the pass.
  // Once cued, only a car between the two drivers actually breaks the tow.
  if (
    (aligned || duel.charge === 1) &&
    !passingLaneClear(
      run,
      duel.draftLane,
      ready ? 0 : 0.4 * pace,
      gap * DEPTH_PER_SECOND,
    )
  ) {
    duel.charge = 0;
    duel.phase = 'wait';
    return;
  }
  const chargeTime = run.build.draftKit ? 0.45 : 1.1;
  if (aligned) {
    duel.charge = Math.min(1, duel.charge + dt / chargeTime);
    duel.phase = 'drafting';
  }
  if (duel.charge === 1 || (aligned && duel.notes >= 2)) {
    // Allow time for one lane change and the player's rear bumper to clear the rival.
    const passTime = 0.55 + (gap + BUMPER) / (0.55 * pace);
    // Leave half a second to react before showing the arrow.
    const remaining = (1 - duel.charge) * chargeTime;
    // Aya can take the middle before the draft finishes charging.
    if (
      remaining > 0 &&
      duel.draftLane === -1 &&
      movingToMiddle(run, duel, remaining * pace)
    )
      return;
    const lookahead = pace * (1.58 * passTime + (ready ? 0 : 0.5) + remaining);
    const target = Math.round(run.lane);
    if (Math.abs(offset) < Math.max(0.53, width)) {
      const direction = passingDirection(
        run,
        duel,
        width,
        lookahead,
        preferred,
        pace,
      );
      if (duel.charge < 1) {
        duel.preview = direction;
        return;
      }
      duel.passDirection = direction;
      duel.phase = direction ? 'ready' : 'wait';
      return;
    }
    // Check the actual exit again. Traffic can move after the cue.
    if (
      Math.abs(run.lane) <= 1.32 &&
      passOpen(run, duel, target, width, lookahead)
    ) {
      duel.burst = Math.max(2.4, passTime);
      duel.charge = 0;
      duel.phase = 'passing';
      return;
    }
  }
  if (Math.abs(offset) >= 0.53) {
    duel.charge = 0;
    duel.phase = 'chase';
  }
}

// The rival travels on the same stage clock as the player. A clear lane
// alongside the rival lets either a normal boost or a charged tow win the pass.
export function stepRival(run, road, control, pace, dt) {
  if (run.trial || road.index === 0) return;
  let duel = run.duel;
  if (control.phase !== 'road' && control.phase !== 'coast') {
    if (duel) {
      duel.closed = true;
      duel.burst = 0;
    }
    return;
  }
  if (!duel) {
    if (run.progress < road.start + 1 || run.progress > road.end - 5) return;
    // The next boarding or beach handoff can end driving before the stage ends.
    if (
      control.phase === 'coast' &&
      controlAt(run.progress + 5).phase !== 'coast'
    )
      return;
    const { preferred, invited } = run.rivals;
    const rival =
      preferred || invited[Math.floor((road.index - 1) / 2) % invited.length];
    const fork = NAV.upcoming(run.progress, run.routeChoices);
    if (fork?.alternate && !run.routeChoices[fork.id]) return;
    duel = run.duel = {
      rival,
      notes: run.rivalNotes?.[rival.id] || 0,
      city: road.name,
      position:
        run.progress + APPROACH_DEPTH + (rival.id === 'miki' ? 0.45 : 0.62),
      lane: rival.lane,
      start: run.progress,
      age: 0,
      charge: 0,
      burst: 0,
      phase: 'chase',
      ended: null,
    };
  }
  if (duel.closed) return;
  if (duel.ended !== null && run.elapsed - duel.ended > 2.2) {
    duel.burst = 0;
    duel.closed = true;
    return;
  }
  duel.burst = Math.max(0, duel.burst - dt);
  const recovering = recoveringFromTraffic(run, duel);
  const speed = driveRival(run, duel, road, rivalDepth(run, duel), recovering);
  let targetLane = recovering
    ? duel.trafficHit.lane
    : movingToMiddle(run, duel)
      ? 0
      : (duel.skillLane ?? duel.rival.lane);
  // Once the driver takes the cue, keep the rival's recovery or lane change
  // inside her own lane. Bumper and side contact still use the actual bodies.
  if (
    duel.phase === 'passing' ||
    (duel.phase === 'ready' &&
      (duel.skillLane !== undefined || Math.abs(run.velocity) > 0.15))
  )
    targetLane = clamp(targetLane, duel.draftLane - 0.2, duel.draftLane + 0.2);
  const laneStep = (recovering ? 2.5 : duel.rival.steer) * dt;
  const travel = clamp(targetLane - duel.lane, -laneStep, laneStep);
  duel.lane += travel;
  // Loose curls and ribbons trail the turn, then settle as the car straightens.
  duel.sway = clamp((duel.sway || 0) * Math.exp(-9 * dt) - travel * 10, -1, 1);
  if (duel.phase === 'won') {
    duel.position = Math.min(
      run.progress - BUMPER,
      duel.position + dt * pace * 0.6,
    );
    return;
  }
  // Ease into drafting range using the same position as bumper contact.
  const approach = approachOffset(duel.age);
  duel.age += dt;
  const slowdown = recovering ? 0.8 : 1;
  duel.position +=
    dt * pace * speed * slowdown + approachOffset(duel.age) - approach;
  const roadWidth = profileAtTime(run.progress, run.routeChoices).width;
  if (duel.ended === null)
    race(run, duel, duel.position - run.progress, pace, dt, roadWidth);
  resolveRivalTraffic(run, duel, rivalDepth(run, duel), roadWidth);
  if (
    duel.ended === null &&
    (duel.position >= road.end || run.progress >= road.end - 0.05)
  ) {
    duel.phase = 'missed';
    duel.ended = run.elapsed;
    duel.burst = 0;
  }
}

export function rivalPullingAway(run) {
  return (
    run.duel.age >= APPROACH &&
    run.duel.position - run.progress > draftRange(run.duel)
  );
}

export function rivalSprite(run) {
  const duel = run?.duel;
  if (!duel || duel.closed || run.crash) return null;
  const z = rivalDepth(run, duel);
  if (z < 10 || z > 1200) return null;
  return {
    type: 'traffic',
    opacity:
      clamp(duel.age / 0.35) *
      (duel.ended === null ? 1 : clamp((duel.ended + 2.2 - run.elapsed) / 0.5)),
    lane: duel.lane,
    z,
    rival: duel.rival,
    yaw: run.reducedMotion ? 0 : -(duel.sway || 0) * 0.055,
    skillActive: duel.usingSkill && duel.ended === null,
    signal: Math.sign((duel.skillLane ?? duel.lane) - duel.lane),
    sway: run.reducedMotion ? 0 : Math.round(2 * (duel.sway || 0)),
    braking: Boolean(recoveringFromTraffic(run, duel)),
    contactSide:
      duel.impactAt != null && run.elapsed - duel.impactAt < 0.25
        ? duel.impactSide
        : duel.trafficHit && run.elapsed - duel.trafficHit.at < 0.25
          ? duel.trafficHit.side
          : null,
    wake:
      duel.age > 0.65 &&
      duel.ended === null &&
      ['chase', 'drafting', 'ready', 'wait'].includes(duel.phase),
  };
}
