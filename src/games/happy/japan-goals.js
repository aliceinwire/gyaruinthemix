import { CHAIN_GOAL } from './chain.js';
import { TOUR_ROADS, sceneForStage } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { RIVALS } from './rivals.js';

export { japanGoalCopy } from './japan-goal-copy.js';

// The first ending in each region is earned simply by arriving.
const challenges = {
  hokkaido: [
    ['landings', 3],
    ['stops', 2],
  ],
  tohoku: [
    ['helpers', 2],
    ['passes', 4],
  ],
  kanto: [
    ['places', 7],
    ['cover', 1],
  ],
  chubu: [
    ['models', 2],
    ['double', 1],
  ],
  kansai: [
    ['duels', 2],
    ['slings', 3],
  ],
  chugoku: [
    ['invites', 2],
    ['echo', 3],
  ],
  shikoku: [
    ['relay', 1],
    ['pair', 1],
  ],
  kyushu: [
    ['stake', 1],
    ['keep', 1],
  ],
  okinawa: [
    ['friends', 3],
    ['islands', 4],
  ],
  tokyo: [],
};
const targets = Object.fromEntries(Object.values(challenges).flat());
const cities = new Set(
  Object.values(TOUR_ROADS)
    .flat()
    .map((s) => s.name),
);
function validMark(key, value) {
  if (typeof value !== 'string') return false;
  if (['slings', 'friends', 'helpers'].includes(key))
    return RIVALS.some((r) => r.id === value);
  if (key === 'models') return /^[0-2]$/.test(value);
  if (key === 'places') return /^[0-6]$/.test(value);
  if (key === 'passes' || key === 'echo')
    return (
      cities.has(value.slice(0, -1)) &&
      /^[0-3]$/.test(value.at(-1)) &&
      Number(value.at(-1)) < targets[key]
    );
  return cities.has(value);
}
function goalFor(region, goal) {
  return challenges[region]?.[goal - 1] || [];
}
function islandCount(visited) {
  const honshu = ['tohoku', 'kanto', 'chubu', 'kansai', 'chugoku'];
  return (
    ['hokkaido', 'shikoku', 'kyushu'].filter((id) => visited.includes(id))
      .length + Number(honshu.some((id) => visited.includes(id)))
  );
}

export function createJapanGoals(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.japan.goals.v1.');

  // Bounded sets of city, driver or car identities make settlement idempotent,
  // including when a recovered save crosses a checkpoint a second time.
  function seen(key) {
    try {
      const saved = JSON.parse(db.read(key) || '[]');
      if (Array.isArray(saved))
        return new Set(
          saved.slice(0, targets[key]).filter((v) => validMark(key, v)),
        );
    } catch {}
    return new Set();
  }
  function credit(key, ...items) {
    const saved = seen(key);
    const before = saved.size;
    for (const item of items) {
      if (saved.size >= targets[key]) break;
      if (validMark(key, item)) saved.add(item);
    }
    if (saved.size > before) db.write(key, JSON.stringify([...saved]));
  }
  function count(key, visited) {
    return key === 'islands' ? islandCount(visited) : key ? seen(key).size : 0;
  }
  function reward(region, t) {
    return t('jpPerk_' + region);
  }
  function options(region, t, visited = []) {
    if (!Object.hasOwn(challenges, region)) return [];
    return [[], ...challenges[region]].map(([key, target = 0], goal) => {
      const n = count(key, visited);
      return {
        title: t('jpEnd_' + region + goal),
        scene: t('jpScene_' + region + goal),
        objective: t(
          key ? 'jpGoal_' + key : region === 'tokyo' ? 'jpTokyo' : 'jpArrive',
        ),
        perk: reward(region, t),
        target,
        count: n,
        progress: key ? n + '/' + target : '',
      };
    });
  }
  function earned(region, goal, visited = []) {
    if (!Object.hasOwn(challenges, region)) return false;
    if (goal === 0) return true;
    if (goal !== 1 && goal !== 2) return false;
    const [key, target] = goalFor(region, goal);
    return Boolean(key && count(key, visited) >= target);
  }

  function prepare(run, visited = []) {
    const trip = run.japan;
    const [key] = goalFor(trip.objective ?? trip.region, trip.goal);
    // Local crews can invite drivers without awarding any garage victories.
    run.rivals = {
      invited: RIVALS,
      preferred:
        run.rivals.preferred ||
        RIVALS[Math.max(0, run.checkpoint - 1) % RIVALS.length],
    };
    run.japanLeg = {
      key,
      index: run.checkpoint,
      perks: visited,
      passes: 0,
      winIds: new Set(),
      slings: new Set(),
    };
  }
  function equip(run, visited = run.japanLeg.perks) {
    const leg = run.japanLeg;
    leg.perks = visited;
    if (!run.club) return;
    const { show, pit, meet, team } = run.club;
    if (visited.includes('hokkaido'))
      show.landings = Math.max(show.landings, 1);
    if (visited.includes('chugoku')) show.echo = true;
    if (visited.includes('shikoku')) pit.paired = true;
    if (visited.includes('tohoku'))
      run.chain.points = Math.max(run.chain.points, 1);
    const teamGoal = ['helpers', 'double', 'invites'].includes(leg.key);
    if (leg.key === 'relay' || leg.key === 'duels' || teamGoal) {
      const relay = leg.key === 'relay';
      if (relay) team.lead = null;
      meet.format = relay ? 'Relay' : 'Duel';
      meet.target = run.checkpoint === 0 ? 0 : relay ? 2 : 1;
      meet.fee = relay ? 0 : Math.min(meet.fee, 1);
    }
    if (meet.format === 'Duel' && visited.includes('kansai')) meet.fee = 0;
    if (!run.checkpoint) return;
    if (leg.key === 'slings' || leg.key === 'friends') {
      team.lead = null;
      if (run.rivals.manual) return;
      const prior = seen(leg.key);
      const rival = RIVALS.find(
        (r) =>
          !prior.has(r.id) &&
          (leg.key !== 'friends' || !run.rivalNotes?.[r.id]),
      );
      if (rival) run.rivals = { ...run.rivals, preferred: rival };
    } else if (teamGoal) {
      const helped = seen('helpers');
      const helpers = run.rivals.manual
        ? RIVALS.filter((r) => r !== run.rivals.preferred)
        : RIVALS;
      const lead =
        (helped.size < targets.helpers &&
          helpers.find((r) => !helped.has(r.id))) ||
        team.lead ||
        helpers[(run.checkpoint - 1) % helpers.length];
      team.lead = lead;
      if (!team.crew.includes(lead)) team.crew = [lead];
      if (run.rivals.preferred === lead)
        run.rivals = {
          ...run.rivals,
          preferred: RIVALS.find((r) => r !== lead),
        };
      team.from = sceneForStage(run.checkpoint - 1, run.routeChoices).name;
      team.invite = 'race';
    }
  }
  function tick(run, frame = {}) {
    const leg = run.japanLeg;
    if (!leg) return;
    const { perks } = leg;
    if (run.duel?.teammate && run.duel.assisted) leg.helper = run.duel.rival.id;
    if (frame.heart) {
      if (perks.includes('chubu') && run.club?.shop.project)
        run.boost = Math.min(100, run.boost + 5);
      if (perks.includes('okinawa') && !leg.firstHeart) {
        leg.firstHeart = true;
        run.chain.points = Math.min(CHAIN_GOAL, run.chain.points + 1);
      }
    }
    const win = frame.won;
    if (!win || leg.winIds.has(win.id)) return;
    leg.winIds.add(win.id);
    if (win.slingshot) {
      leg.slings.add(win.id);
      if (perks.includes('kanto')) run.boost = Math.min(100, run.boost + 15);
    }
    if (perks.includes('kyushu')) run.health = Math.min(100, run.health + 5);
  }
  function settle(run, result) {
    const leg = run.japanLeg;
    if (!leg || leg.settled || run.trial || result?.index !== leg.index) return;
    leg.settled = true;
    const { name } = result;
    const { passes = leg.passes, win } = run.club || {};
    const recruited = RIVALS.filter((r) => run.rivalNotes?.[r.id] > 0).map(
      (r) => r.id,
    );
    credit('friends', ...recruited, ...leg.winIds);
    credit('slings', ...leg.slings);
    if (leg.helper) {
      credit('helpers', leg.helper);
      if (win) credit('double', name);
    }
    if (passes)
      credit(
        'passes',
        ...Array.from({ length: Math.min(passes, 4) }, (_, i) => name + i),
      );
    if (!run.club) return;
    const { show, pit, team, series, shop, meet } = run.club;
    if (show.jumps) credit('landings', name);
    if (show.gold)
      credit(
        'echo',
        ...Array.from({ length: Math.min(show.gold, 3) }, (_, i) => name + i),
      );
    if (pit.done) {
      credit('stops', name);
      if (pit.paired) credit('pair', name);
    }
    if (team.paid != null && win) credit('invites', name);
    const ahead = series.passes + series.beaten.length;
    credit('places', ...Array.from({ length: ahead }, (_, i) => String(i)));
    if (win && series.risk) credit('stake', name);
    if (win && shop.project?.stage >= 1 && shop.retained !== false) {
      credit('cover', name);
      credit('models', String(shop.project.model));
      if (shop.project.stage >= 2) credit('keep', name);
    }
    if (meet.count) credit('duels', name);
    if (meet.count === 2) credit('relay', name);
  }
  return { options, earned, reward, prepare, equip, tick, settle };
}
