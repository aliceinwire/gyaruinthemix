import { clamp, PLAYER_Z } from './route.js';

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
    duel = run.duel = {
      rival,
      city: road.name,
      position: run.progress + 0.62,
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
  if (duel.ended === null && offset < 0.53)
    duel.position = Math.max(duel.position, run.progress + 0.18);
  const gap = duel.position - run.progress;
  duel.burst = Math.max(0, duel.burst - dt);
  if (duel.ended !== null) return;
  if (gap <= 0 && offset >= 0.53) {
    duel.phase = 'won';
    duel.ended = run.elapsed;
    run.rivalVictory = {
      car: run.build.id,
      city: road.name,
      id: duel.rival.id,
    };
  } else if (duel.position >= road.end || run.progress >= road.end - 0.05) {
    duel.phase = 'missed';
    duel.ended = run.elapsed;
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
}

export function rivalSprite(run) {
  const duel = run?.duel;
  if (!duel || duel.closed || run.crash) return null;
  const z = PLAYER_Z + (duel.position - run.progress) * 64;
  if (z < 10 || z > 1200) return null;
  return {
    type: 'traffic',
    kind: duel.rival.kind,
    lane: duel.lane,
    z,
    rival: duel.rival,
    wake: duel.ended === null && duel.phase !== 'passing',
  };
}
