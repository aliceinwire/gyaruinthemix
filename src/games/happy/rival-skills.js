import { PLAYER_Z } from './route.js';
import { trafficAt, CONTACT_DEPTH } from './traffic.js';

// Check the space ahead of the rival, not the gap behind her where the
// player drafts. Never cross the player's lane while running side by side.
function clearLane(run, lane, z, cars) {
  return (
    !(z < PLAYER_Z + 2 * CONTACT_DEPTH && Math.abs(run.lane - lane) < 0.8) &&
    !cars.some(
      (car) =>
        Math.abs(car.lane - lane) < 0.8 &&
        car.z > z - 2 * CONTACT_DEPTH &&
        car.z < z + 100,
    )
  );
}
function changeLane(run, duel, z) {
  const { rival, age } = duel;
  if (age < 1.6) return;
  let lanes;
  switch (rival.skill) {
    case 'sweep':
      // Sora crosses one lane at a time, checking the second gap afresh.
      if (duel.skillLane === undefined && age >= 3.4) lanes = [0];
      else if (duel.skillLane === 0 && Math.abs(duel.lane) < 0.05 && age >= 5.5)
        lanes = [-1];
      else return;
      break;
    case 'dodge':
      if (duel.skillLane !== undefined) return;
      lanes = [-1, 1];
      break;
    case 'escape':
      if (
        duel.skillLane !== undefined ||
        duel.phase !== 'drafting' ||
        duel.charge < 0.4
      )
        return;
      lanes = [0];
      break;
    default:
      return;
  }
  const cars = trafficAt(run.progress, run.traffic);
  if (
    rival.skill === 'dodge' &&
    !cars.some(
      (car) =>
        Math.abs(car.lane - duel.lane) < 0.65 && car.z > z && car.z < z + 120,
    )
  )
    return;
  const target = lanes.find((lane) => clearLane(run, lane, z, cars));
  if (target !== undefined) duel.skillLane = target;
}

// Skills spend time on the same clock as the duel. A signalled pass
// always takes priority over a defensive move or a speed burst.
export function driveRival(run, duel, road, z, recovering) {
  const { rival, age, phase } = duel;
  duel.usingSkill = false;
  if (
    duel.ended !== null ||
    recovering ||
    phase === 'passing' ||
    phase === 'ready' ||
    duel.teammate
  )
    return rival.pace;
  switch (rival.skill) {
    case 'launch':
      duel.usingSkill = age >= 1.55 && age < 2.75;
      break;
    case 'pulse':
      duel.usingSkill = age >= 2 && (age - 2) % 4 < 0.85;
      break;
    case 'rebound':
      duel.usingSkill =
        !!duel.trafficHit && run.elapsed - duel.trafficHit.at < 1.55;
      break;
    case 'counter':
      duel.usingSkill = age >= 1.55 && run.boosting && !run.chain.active;
      break;
    case 'finish':
      duel.usingSkill = road.end - run.progress <= 4;
      break;
    case 'dodge':
    case 'escape':
    case 'sweep':
      changeLane(run, duel, z);
      duel.usingSkill =
        duel.skillLane !== undefined &&
        Math.abs(duel.lane - duel.skillLane) > 0.05;
      break;
  }
  return duel.usingSkill && rival.sprint ? rival.sprint / 340 : rival.pace;
}
