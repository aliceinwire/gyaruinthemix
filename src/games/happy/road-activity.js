import { RIVALS } from './rivals.js';

const driver = (id) => RIVALS.find((r) => r.id === id);
const count = (n, max = 100) =>
  Number.isInteger(n) && n > 0 && n <= max ? n : 0;
const drivers = (ids) =>
  Array.isArray(ids)
    ? RIVALS.map((r) => r.id).filter((id) => ids.includes(id))
    : [];

// A city fork can lock while a rival is still racing. Keep their position
// and draft, but never replay the one-frame victory notification.
export function roadDuel(duel, scene) {
  if (!duel) return null;
  const rival = scene ? driver(duel.rival) : duel.rival.id;
  const { city, phase, position, lane, start, age, charge, burst, ended } =
    duel;
  if (
    !rival ||
    (scene && city !== scene.name) ||
    ![
      'chase',
      'alongside',
      'drafting',
      'wait',
      'ready',
      'passing',
      'bumper',
      'scrape',
      'missed',
      'won',
    ].includes(phase) ||
    ![position, lane, start, age, charge, burst].every(Number.isFinite) ||
    (ended !== null && !Number.isFinite(ended)) ||
    Math.abs(lane) > 2.1 ||
    charge < 0 ||
    charge > 1 ||
    burst < 0 ||
    burst > 10
  )
    return null;
  const copy = {
    rival,
    city,
    phase,
    position,
    lane,
    start,
    age,
    charge,
    burst,
    ended,
  };
  for (const key of ['notes', 'draftLane', 'impactAt', 'impactSide', 'sway'])
    if (Number.isFinite(duel[key])) copy[key] = duel[key];
  for (const key of ['passDirection', 'preview'])
    if (duel[key] === 'left' || duel[key] === 'right') copy[key] = duel[key];
  const skill = (scene ? rival : duel.rival).skill;
  const laneTarget = duel.skillLane;
  if (
    (skill === 'dodge' && [-1, 1].includes(laneTarget)) ||
    (skill === 'escape' && laneTarget === 0) ||
    (skill === 'sweep' && [0, -1].includes(laneTarget))
  )
    copy.skillLane = laneTarget;
  if (phase === 'ready' && !copy.passDirection) copy.phase = 'drafting';
  for (const key of ['closed', 'teammate', 'assisted', 'touching'])
    if (duel[key] === true) copy[key] = true;
  const hit = duel.trafficHit;
  if (hit && [hit.at, hit.side, hit.lane].every(Number.isFinite))
    copy.trafficHit = { at: hit.at, side: hit.side, lane: hit.lane };
  return copy;
}

// Club rules and equipment are rebuilt by enterCity. Only carry over
// progress earned on this leg, never the activity object or its callbacks.
export function roadActivity({ club, japanLeg: leg }) {
  if (!club && !leg) return;
  const result = { id: club && 'tour', passes: club?.passes ?? leg.passes };
  if (leg) {
    result.leg = {
      firstHeart: leg.firstHeart,
      helper: leg.helper,
      winIds: [...leg.winIds],
      slings: [...leg.slings],
    };
  }
  if (!club) return result;
  result.hearts = club.hearts;
  if (club.win) result.win = { id: club.win.id, slingshot: club.win.slingshot };
  const { series, show, pit, team, meet } = club;
  result.series = {
    passes: series.passes,
    beaten: [...series.beaten],
    locked: series.locked,
    encountered: series.encountered,
    won: series.won,
    next: series.next,
    committed: series.fork === null,
  };
  result.show = { gold: show.gold, jumps: show.jumps, target: show.target };
  result.pit = { done: pit.done, observed: pit.observed };
  result.team = { paid: team.paid, lead: team.lead?.id };
  result.meet = { first: meet.first, count: meet.count, second: meet.second };
  return result;
}

export function restoreRoadActivity(run, road) {
  const { club, japanLeg: leg } = run;
  const data = road.activity;
  if (leg && data?.leg) {
    leg.firstHeart = data.leg.firstHeart === true;
    leg.helper = driver(data.leg.helper)?.id;
    leg.winIds = new Set(drivers(data.leg.winIds));
    leg.slings = new Set(drivers(data.leg.slings));
    if (!club) leg.passes = count(data.passes);
  }
  if (!club || !data) return;
  club.passes = count(data.passes);
  if (
    Number.isInteger(data.hearts) &&
    data.hearts >= 0 &&
    data.hearts <= run.hearts
  )
    club.hearts = data.hearts;
  if (driver(data.win?.id))
    club.win = {
      id: data.win.id,
      city: road.from,
      car: run.build.id,
      slingshot: data.win.slingshot === true,
    };
  const { series, pit, team, meet } = data;
  if (series) {
    const state = club.series;
    state.passes = count(series.passes, 4);
    state.beaten = drivers(series.beaten).slice(0, 3);
    state.locked = series.locked === true;
    state.encountered = series.encountered === true;
    state.won = series.won === true;
    if (['bank', 'risk', 'license'].includes(series.next))
      state.next = series.next;
    if (series.committed === true) state.fork = null;
  }
  if (data.show) {
    const state = club.show;
    state.gold = count(data.show.gold);
    state.jumps = count(data.show.jumps, 2);
    state.hits = state.gold + state.jumps;
    const target = data.show.target;
    if (
      Number.isFinite(target?.time) &&
      target.time > run.progress &&
      target.time - run.progress <= 1.56 &&
      count(target.depth, 4) &&
      Array.isArray(target.lanes) &&
      target.lanes.length > 0 &&
      target.lanes.length <= 2 &&
      target.lanes.every((lane) => [-1, 0, 1].includes(lane))
    )
      state.target = {
        time: target.time,
        depth: target.depth,
        lanes: [...target.lanes],
        split: target.split === true,
      };
  }
  if (pit) {
    const state = club.pit;
    state.observed = pit.observed === true;
    if (Number.isFinite(pit.done)) state.done = pit.done;
  }
  if (Number.isFinite(team?.paid)) club.team.paid = team.paid;
  if ((team && !team.lead) || (run.duel && !run.duel.teammate))
    club.team.lead = null;
  if (meet) {
    const state = club.meet;
    state.first = driver(meet.first)?.id;
    state.count = count(meet.count, state.target);
    state.second = meet.second === true;
  }
}
