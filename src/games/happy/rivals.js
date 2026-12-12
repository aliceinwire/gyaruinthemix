import { clamp, NAV, PLAYER_Z, profileAtTime } from './route.js';
import {
  contactWidth,
  CONTACT_DEPTH,
  IMPACT_GRACE,
  passingLaneClear,
} from './traffic.js';

export const RIVALS = [
  { id: 'miki', name: 'Miki', kind: 0, color: '#ff81b6', lane: 1, pace: 1.005 },
  { id: 'aya', name: 'Aya', kind: 2, color: '#65f6df', lane: -1, pace: 1.02 },
  { id: 'rin', name: 'Rin', kind: 3, color: '#ffdb69', lane: 0, pace: 1.035 },
];
export const TITLE_WINS = 3;

export function tourRivals(cityCount, preferred) {
  const invited = RIVALS.slice(0, 1 + cityCount);
  return { invited, preferred: invited.find((r) => r.id === preferred) };
}

// Rival positions use the stage clock; projection and bumper contact share this scale.
const DEPTH_PER_SECOND = 64;
const BUMPER = CONTACT_DEPTH / DEPTH_PER_SECOND;
export const MIKI_WIDTH = 60;

function winPass(run, duel) {
  duel.phase = 'won';
  duel.ended = run.elapsed;
  run.rivalVictory = { car: run.build.id, city: duel.city, id: duel.rival.id };
}

function mikiContact(run, duel, gap, width) {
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
      run.health = Math.max(0, run.health - (sideContact ? 4 : 10));
      run.invulnerable = IMPACT_GRACE;
      run.collision = sideContact ? 0.16 : 0.28;
    }
  }
  return true;
}

function raceMiki(run, duel, gap, pace, dt) {
  const width = contactWidth(
    MIKI_WIDTH,
    profileAtTime(run.progress, run.routeChoices).width,
  );
  if (mikiContact(run, duel, gap, width)) return;
  if (duel.impactAt != null && run.elapsed - duel.impactAt < 0.7) return;
  const offset = duel.lane - run.lane;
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
  if (gap < BUMPER || gap > 1.65 || run.speed < 230 || offset < -0.53) {
    duel.charge = 0;
    duel.phase = 'chase';
    return;
  }
  if (Math.abs(offset) < 0.4) {
    duel.charge = Math.min(
      1,
      duel.charge + dt / (run.build.draftKit ? 0.45 : 1.1),
    );
    duel.phase = 'drafting';
  }
  if (duel.charge === 1) {
    // Allow time for one lane change and the player's rear bumper to clear Miki.
    const passTime = 0.55 + (gap + BUMPER) / (0.55 * pace);
    const lookahead = 1.58 * pace * passTime;
    if (passingLaneClear(run, 0, lookahead)) {
      duel.phase = 'ready';
      if (offset >= Math.max(0.53, width)) {
        duel.burst = Math.max(2.4, passTime);
        duel.charge = 0;
        duel.phase = 'passing';
      }
    } else if (Math.abs(offset) >= 0.53) {
      duel.charge = 0;
      duel.phase = 'chase';
    } else duel.phase = 'wait';
  } else if (Math.abs(offset) >= 0.53) {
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
    const { preferred, invited } = run.rivals;
    const rival =
      preferred || invited[Math.floor((road.index - 1) / 2) % invited.length];
    if (rival.id === 'miki') {
      const fork = NAV.upcoming(run.progress, run.routeChoices);
      if (fork?.alternate && !run.routeChoices[fork.id]) return;
    }
    duel = run.duel = {
      rival,
      city: road.name,
      position: run.progress + (rival.id === 'miki' ? 0.45 : 0.62),
      lane: rival.lane,
      start: run.progress,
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
  const changesLane = duel.rival.id === 'aya' && run.progress - duel.start > 5;
  const targetLane = changesLane ? 0 : duel.rival.lane;
  duel.lane += clamp(targetLane - duel.lane, -dt, dt);
  duel.position += dt * pace * duel.rival.pace;
  const offset = Math.abs(run.lane - duel.lane);
  if (duel.rival.id !== 'miki' && duel.ended === null && offset < 0.53)
    duel.position = Math.max(duel.position, run.progress + 0.18);
  const gap = duel.position - run.progress;
  duel.burst = Math.max(0, duel.burst - dt);
  if (duel.ended !== null) return;
  if (duel.rival.id === 'miki') {
    raceMiki(run, duel, gap, pace, dt);
  } else if (gap <= 0 && offset >= 0.53) {
    winPass(run, duel);
  } else if (gap < 2.2 && offset < 0.4 && run.speed >= 230) {
    duel.charge = Math.min(
      1,
      duel.charge + dt / (run.build.draftKit ? 0.45 : 1.1),
    );
    duel.phase = duel.charge === 1 ? 'ready' : 'drafting';
  } else if (duel.phase === 'ready' && gap < 2.2 && offset >= 0.53) {
    duel.burst = 2.4;
    duel.charge = 0;
    duel.phase = 'passing';
  } else if (
    duel.burst === 0 &&
    (offset >= 0.53 || gap >= 2.2 || run.speed < 230)
  ) {
    duel.charge = 0;
    duel.phase = 'chase';
  }
  if (
    duel.ended === null &&
    (duel.position >= road.end || run.progress >= road.end - 0.05)
  ) {
    duel.phase = 'missed';
    duel.ended = run.elapsed;
    duel.burst = 0;
  }
}

export function rivalSprite(run) {
  const duel = run?.duel;
  if (!duel || duel.closed || run.crash) return null;
  const z = PLAYER_Z + (duel.position - run.progress) * DEPTH_PER_SECOND;
  if (z < 10 || z > 1200) return null;
  return {
    type: 'traffic',
    kind: duel.rival.kind,
    lane: duel.lane,
    z,
    rival: duel.rival,
    contactSide:
      duel.impactAt != null && run.elapsed - duel.impactAt < 0.25
        ? duel.impactSide
        : null,
    wake:
      duel.ended === null &&
      ['chase', 'drafting', 'ready', 'wait'].includes(duel.phase),
  };
}
