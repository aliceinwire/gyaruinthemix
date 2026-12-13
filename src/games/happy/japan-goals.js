import { CHAIN_GOAL } from './chain.js';
import { JAPAN_SCENES, sceneForStage } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { RIVALS } from './rivals.js';

export { japanGoalCopy } from './japan-goal-copy.js';

// The first ending in each region is earned simply by arriving.
const challenges = {
  hokkaido: [
    ['show', 'landings', 3],
    ['pit', 'stops', 2],
  ],
  tohoku: [
    ['team', 'helpers', 2],
    ['series', 'passes', 4],
  ],
  kanto: [
    ['series', 'places', 7],
    ['project', 'cover', 1],
  ],
  chubu: [
    ['project', 'models', 2],
    ['team', 'double', 1],
  ],
  kansai: [
    ['meet', 'duels', 2],
    ['team', 'slings', 3],
  ],
  chugoku: [
    ['team', 'invites', 2],
    ['show', 'echo', 3],
  ],
  shikoku: [
    ['meet', 'relay', 1],
    ['pit', 'pair', 1],
  ],
  kyushu: [
    ['series', 'stake', 1],
    ['project', 'keep', 1],
  ],
  okinawa: [
    ['team', 'friends', 3],
    ['tour', 'islands', 4],
  ],
  tokyo: [],
};
const targets = Object.fromEntries(
  Object.values(challenges)
    .flat()
    .map(([, id, target]) => [id, target]),
);
const cities = new Set(
  Object.values(JAPAN_SCENES)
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
  return challenges[region]?.[goal - 1] || ['tour'];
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
    return [['tour'], ...challenges[region]].map(
      ([activity, key, target = 0], goal) => {
        const n = count(key, visited);
        return {
          activity,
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
      },
    );
  }
  function earned(region, goal, visited = []) {
    if (!Object.hasOwn(challenges, region)) return false;
    if (goal === 0) return true;
    if (goal !== 1 && goal !== 2) return false;
    const [, key, target] = goalFor(region, goal);
    return Boolean(key && count(key, visited) >= target);
  }

  function prepare(run, visited = []) {
    const trip = run.japan;
    const [activity, key] = goalFor(trip.objective ?? trip.region, trip.goal);
    trip.activity = trip.goal === 0 ? trip.cruiseActivity || 'tour' : activity;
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
    const state = run.club?.state;
    if (!state) return;
    switch (run.club.id) {
      case 'show':
        if (leg.key === 'landings') state.style = 'truck';
        if (leg.key === 'echo') {
          state.style = 'echo';
          state.split = false;
        }
        if (visited.includes('hokkaido'))
          state.landings = Math.max(state.landings, 1);
        if (visited.includes('chugoku')) state.echo = true;
        break;
      case 'pit':
        if (visited.includes('shikoku')) state.paired = true;
        break;
      case 'series':
        if (visited.includes('tohoku'))
          run.chain.points = Math.max(run.chain.points, 1);
        break;
      case 'meet':
        if (leg.key === 'relay' || leg.key === 'duels') {
          const relay = leg.key === 'relay';
          state.format = relay ? 'Relay' : 'Duel';
          state.target = run.checkpoint === 0 ? 0 : relay ? 2 : 1;
          // The regional relay invitation covers both drivers' entries.
          state.fee = relay ? 0 : Math.min(state.fee, 1);
        }
        if (state.format === 'Duel' && visited.includes('kansai'))
          state.fee = 0;
        break;
      case 'team': {
        if (!run.checkpoint) break;
        if (leg.key === 'slings' || leg.key === 'friends') {
          // Leave the whole stage to the named opponent in a solo challenge.
          state.lead = null;
          const prior = seen(leg.key);
          const rival = RIVALS.find(
            (r) =>
              !prior.has(r.id) &&
              (leg.key !== 'friends' || !run.rivalNotes?.[r.id]),
          );
          if (rival) run.rivals = { ...run.rivals, preferred: rival };
          break;
        }
        if (leg.key || !state.lead) {
          const helped = seen('helpers');
          const lead =
            (helped.size < targets.helpers &&
              RIVALS.find((r) => !helped.has(r.id))) ||
            state.lead ||
            RIVALS[(run.checkpoint - 1) % RIVALS.length];
          state.lead = lead;
          if (!state.crew.includes(lead)) state.crew = [lead];
          if (run.rivals.preferred === lead)
            run.rivals = {
              ...run.rivals,
              preferred: RIVALS.find((r) => r !== lead),
            };
        }
        if (state.lead) {
          state.from = sceneForStage(run.checkpoint - 1, run.routeChoices).name;
          state.invite = 'race';
        }
        break;
      }
    }
  }
  function tick(run, frame = {}) {
    const leg = run.japanLeg;
    if (!leg) return;
    const { perks } = leg;
    if (run.duel?.teammate && run.duel.assisted) leg.helper = run.duel.rival.id;
    if (frame.heart) {
      if (perks.includes('chubu') && run.club?.state.project)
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
    const { id, state, passes = leg.passes, win } = run.club || {};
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
    if (!state) return;
    switch (id) {
      case 'show':
        if (state.style === 'truck') {
          if (state.hits) credit('landings', name);
        } else if (state.style === 'echo' && !state.split && state.hits) {
          credit(
            'echo',
            ...Array.from(
              { length: Math.min(state.hits, 3) },
              (_, i) => name + i,
            ),
          );
        }
        break;
      case 'pit':
        if (state.done) {
          credit('stops', name);
          if (state.paired) credit('pair', name);
        }
        break;
      case 'team':
        if (state.paid != null && win) credit('invites', name);
        break;
      case 'series': {
        const ahead = state.passes + state.beaten.length;
        credit('places', ...Array.from({ length: ahead }, (_, i) => String(i)));
        if (win && state.risk) credit('stake', name);
        break;
      }
      case 'project':
        if (win && state.project?.stage >= 1 && state.retained !== false) {
          credit('cover', name);
          credit('models', String(state.project.model));
          if (state.project.stage >= 2) credit('keep', name);
        }
        break;
      case 'meet':
        if (state.target > 0 && state.count === state.target)
          credit(state.target === 2 ? 'relay' : 'duels', name);
        break;
    }
  }
  return { options, earned, reward, prepare, equip, tick, settle };
}
