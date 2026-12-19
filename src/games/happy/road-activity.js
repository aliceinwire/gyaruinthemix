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
  const state = club?.state;
  const result = { id: club?.id, passes: club?.passes ?? leg.passes };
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
  if (club.id === 'series')
    result.series = {
      passes: state.passes,
      beaten: [...state.beaten],
      locked: state.locked,
      encountered: state.encountered,
      won: state.won,
      next: state.next,
      committed: state.fork === null,
    };
  if (club.id === 'show') result.hits = state.hits;
  if (club.id === 'pit')
    result.pit = { done: state.done, observed: state.observed };
  if (club.id === 'team')
    result.team = { paid: state.paid, lead: state.lead?.id };
  if (club.id === 'meet')
    result.meet = {
      first: state.first,
      count: state.count,
      second: state.second,
    };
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
  if (!club || club.id !== data?.id) return;
  const { state } = club;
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
  if (club.id === 'series' && series) {
    state.passes = count(series.passes, 4);
    state.beaten = drivers(series.beaten);
    state.locked = series.locked === true;
    state.encountered = series.encountered === true;
    state.won = series.won === true;
    if (['bank', 'risk', 'license'].includes(series.next))
      state.next = series.next;
    if (series.committed === true) state.fork = null;
  }
  if (club.id === 'show') state.hits = count(data.hits);
  if (club.id === 'pit' && pit) {
    state.observed = pit.observed === true;
    if (Number.isFinite(pit.done)) state.done = pit.done;
  }
  if (club.id === 'team' && team) {
    if (Number.isFinite(team.paid)) state.paid = team.paid;
    if (!team.lead) state.lead = null;
  }
  if (club.id === 'meet' && meet) {
    state.first = driver(meet.first)?.id;
    state.count = count(meet.count, state.target);
    state.second = meet.second === true;
  }
}
