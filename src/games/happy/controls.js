import { LEGS, state } from './boat.js';
import { carDistance, BEACH } from './ports.js';

export const WATER_LANE = 22;
export const CONTROL_WINDOWS = LEGS.map((leg) => {
  const distance = -240 - leg.startX - 14;
  let low = leg.start,
    high = leg.board;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (carDistance({ leg }, middle) < distance) low = middle;
    else high = middle;
  }
  return { leg, turn: high };
});

// Regional water legs have their own clock. The road clock stays at the pier.
export const vehicleTime = (run) => run.voyage?.time ?? run.progress;

export function controlAt(t) {
  if (t < LEGS[0].start) return { kind: 'car', phase: 'road' };
  for (const { leg, turn } of CONTROL_WINDOWS) {
    if (t < leg.start || t >= leg.exit) continue;
    if (t < turn) return { kind: 'car', phase: 'port-approach', leg };
    if (t < leg.park)
      return {
        kind: 'car',
        phase: 'ramp',
        leg,
        turn,
        place: t < leg.board ? 'FERRY RAMP' : 'CAR DECK',
      };
    if (t < leg.helm)
      return { kind: 'automatic', phase: 'boarding', leg, place: 'CAR DECK' };
    if (t < leg.slow) return { kind: 'boat', phase: 'sailing', leg };
    if (t < leg.dock) return { kind: 'automatic', phase: 'docking', leg };
    if (t < leg.end)
      return {
        kind: 'automatic',
        phase: 'disembarking',
        leg,
        place: 'PORT EXIT',
      };
    return { kind: 'car', phase: 'port-exit', leg };
  }
  if (t >= BEACH.turn) return { kind: 'automatic', phase: 'beach' };
  return { kind: 'car', phase: 'coast' };
}

/** Invert the existing water-distance curve so throttle changes real travel. */
export function advanceBoat(t, knots, dt) {
  const { leg } = controlAt(t);
  if (!leg) return t;
  const distances = leg.waterDistances,
    target = state(t).distance + Math.max(0, knots) * dt;
  let low = Math.floor((leg.helm - leg.start) * 50),
    high = Math.ceil((leg.slow - leg.start) * 50);
  if (target >= distances[high]) return leg.slow;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (distances[mid] <= target) low = mid;
    else high = mid;
  }
  const span = distances[high] - distances[low],
    fraction = span > 0 ? (target - distances[low]) / span : 0;
  return Math.max(t, Math.min(leg.slow, leg.start + (low + fraction) / 50));
}
