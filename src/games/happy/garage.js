import { cityNamed } from './itinerary.js';
import { RIVALS, TITLE_WINS, tourRivals } from './rivals.js';
import { profileStorage } from './profile-storage.js';
import { equipment } from './parts.js';
import { changePart, readShop } from './workshop.js';
import {
  REWARDS,
  baseRanks,
  generationFor,
  partCap,
  rebuildGoal,
  readRanks,
  tuningThresholds,
} from './rebuild.js';
import { PARTS, baseLevels } from './tuning.js';

export const CARS = ['roadster', 'sprint', 'comet'];
export { PARTS };
export const SPECIALTIES = ['slalom', 'launch'];
export const CHAIN_PERKS = {
  slalom: 'reserve',
  launch: 'overdrive',
  draftKit: 'recovery',
};
export const finishPoints = (generation, newStamp = false) =>
  1 + generation + Number(newStamp);
// Keep the pickup radius below one full lane, even at maximum steering.
export const heartReach = (level) =>
  (48 + 8 * Math.min(3, level) + Math.max(0, level - 3) / 4) / 100;
export const starterBuild = Object.freeze({
  id: 'roadster',
  ...baseLevels,
  specialty: 'standard',
  generation: 0,
});

const rankAt = (progress, thresholds) =>
  thresholds.filter((cost) => cost <= progress).length - 1;
// Once all three original perks are unlocked, their equipped slots persist.
const slots = (car, generation) => car + '.' + Math.min(3, generation) + '.';

export function createGarage(storage, rally, tour) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.garage.v1.');
  function owns(car) {
    return (
      car === 'roadster' ||
      (car === 'comet' && tour?.champion() === true) ||
      (car === 'sprint' && rally.stamped('SHIBUYA') && rally.stamped('CHOFU'))
    );
  }
  function active() {
    const car = db.read('selected');
    return owns(car) ? car : 'roadster';
  }
  function cityProgress(car, generation) {
    const progress = { ...baseLevels };
    let finishes = 0;
    for (const key of db.keys('clear.')) {
      const value = db.read(key);
      if (!value?.startsWith(car + '.')) continue;
      const [, round, ...entries] = value.split('.');
      if (!/^\d+$/.test(round) || Number(round) > generation) continue;
      const max = partCap(Number(round));
      let earned = entries.length === 1 && entries[0] === 'engine';
      // Old receipts repeat a part once per point. Newer ones store counts.
      for (const entry of entries) {
        const [part, count = '1'] = entry.split(':');
        const points = Number(count);
        if (
          !PARTS.includes(part) ||
          !Number.isSafeInteger(points) ||
          points <= 0 ||
          points > max
        )
          continue;
        earned = true;
        if (Number(round) === generation)
          progress[part] = Math.min(max, progress[part] + points);
      }
      // One parts point per driven city across all generations, excluding
      // Chana's training of a parked car.
      if (earned && !key.startsWith('clear.crew.')) finishes++;
    }
    return { progress, finishes };
  }
  function state(car = active()) {
    const rebuilds = [0, 1, 2]
      .map((round) => db.read(car + '.rebuild.' + round))
      .filter((perk) => SPECIALTIES.includes(perk) || perk === 'draftKit');
    const ranks =
      rebuilds.length === 3 ? readRanks(db.read(car + '.ranks')) : null;
    const generation = ranks ? generationFor(ranks) : rebuilds.length;
    const thresholds = tuningThresholds(generation);
    const unlocks = rebuilds.filter((perk) => perk !== 'draftKit');
    const draftKit = rebuilds.includes('draftKit');
    const wins = db.keys('rival.' + car + '.').length;
    const { progress, finishes } = cityProgress(car, generation);
    // Earlier builds stored preferences without a generation prefix.
    const selected =
      db.read(slots(car, generation) + 'specialty') ??
      db.read(car + '.specialty');
    const shop = readShop(db.read(car + '.engines'), finishes, car);
    const build = {
      id: car,
      ...equipment(shop),
      ...(draftKit ? { draftKit: true } : {}),
      ...Object.fromEntries(
        PARTS.map((part) => [part, rankAt(progress[part], thresholds)]),
      ),
      ...(generation > 3 ? { ranks } : {}),
      generation,
      specialty: unlocks.includes(selected)
        ? selected
        : unlocks.at(-1) || 'standard',
    };
    const unfinished = PARTS.filter(
      (part) => build[part] < thresholds.length - 1,
    );
    // Any mix of parts can reach the original two-part rebuild cost.
    // A driver may keep tuning the same generation beyond that point.
    const total = PARTS.reduce((n, part) => n + progress[part], 0);
    const rebuildCost = rebuildGoal(generation);
    const ready = total >= rebuildCost;
    if (generation > 3 || (generation === 3 && ready)) build.crown = true;
    const preference = db.read(car + '.target');
    const auto = generation > 0 && preference === 'auto';
    if (auto) unfinished.sort((a, b) => progress[a] - progress[b]);
    else if (unfinished.includes(preference)) {
      unfinished.splice(unfinished.indexOf(preference), 1);
      unfinished.unshift(preference);
    }
    const target = unfinished[0];
    const perks = rebuilds.map((perk) => CHAIN_PERKS[perk]);
    const chosen =
      db.read(slots(car, generation) + 'chain') ?? db.read(car + '.chain');
    const chainPerk = perks.includes(chosen) ? chosen : perks.at(-1);
    const choices = !ready
      ? []
      : ranks
        ? Object.keys(REWARDS)
        : SPECIALTIES.filter((perk) => !unlocks.includes(perk));
    if (wins >= TITLE_WINS && !draftKit) choices.push('draftKit');
    return {
      build,
      shop,
      thresholds,
      progress,
      total,
      rebuildCost,
      unfinished,
      unlocks,
      target,
      auto,
      wins,
      choices,
      perks,
      chainPerk,
    };
  }
  // Train the least developed parked car first. A full build waits for its
  // owner to choose a rebuild and never blocks another car from earning points.
  function trainingBay(car) {
    let next;
    let lowest = Infinity;
    for (const id of CARS) {
      if (id === car || !owns(id)) continue;
      const candidate = state(id);
      if (!candidate.target) continue;
      const points = candidate.total;
      if (
        !next ||
        candidate.build.generation < next.build.generation ||
        (candidate.build.generation === next.build.generation &&
          points < lowest)
      ) {
        lowest = points;
        next = candidate;
      }
    }
    return next;
  }
  return {
    owns,
    trainingBay,
    active,
    state,
    rivals() {
      const cities = new Set(db.keys('rival.').map((key) => key.split('.')[2]));
      return tourRivals(cities.size, db.read('opponent'));
    },
    preferRival(id) {
      if (
        id === 'tour' ||
        this.rivals().invited.some((rival) => rival.id === id)
      )
        db.write('opponent', id);
    },
    winRival(car, city, id) {
      if (
        !owns(car) ||
        !cityNamed(city) ||
        !RIVALS.some((rival) => rival.id === id)
      )
        return;
      const key = 'rival.' + car + '.' + city;
      if (db.read(key)) return false;
      db.write(key, id);
      return true;
    },
    select(car) {
      if (owns(car)) db.write('selected', car);
    },
    fitPart(car, slot, id, expected, confirmReset) {
      if (!owns(car)) return false;
      const next = changePart(
        state(car).shop,
        slot,
        id,
        expected,
        confirmReset,
      );
      return Boolean(next && db.commit(car + '.engines', JSON.stringify(next)));
    },
    target(car, part) {
      if (
        owns(car) &&
        (PARTS.includes(part) ||
          (part === 'auto' && state(car).build.generation))
      )
        db.write(car + '.target', part);
    },
    equipChain(car, perk) {
      if (!owns(car)) return;
      const { build, perks } = state(car);
      if (perks.includes(perk))
        db.write(slots(car, build.generation) + 'chain', perk);
    },
    // A city can train one other car once, even after swapping cars or rebuilding.
    trainParked(car, city) {
      if (!owns(car) || !cityNamed(city)) return null;
      const receipt = 'clear.crew.' + city;
      if (db.read(receipt)) return null;
      const next = trainingBay(car);
      if (!next) return null;
      const { target, build } = next;
      db.write(receipt, [build.id, build.generation, target].join('.'));
      return build.id;
    },
    specialize(car, perk) {
      if (!owns(car)) return;
      const { build, unlocks } = state(car);
      if (unlocks.includes(perk))
        db.write(slots(car, build.generation) + 'specialty', perk);
    },
    clear(build, driveId, index, newStamp = false) {
      if (!owns(build.id)) return null;
      const before = state(build.id);
      const receipt = 'clear.' + driveId + '.' + index;
      if (before.build.generation !== build.generation || db.read(receipt))
        return null;
      const awards = [];
      let remaining = finishPoints(build.generation, newStamp);
      // Keep overflow in this same receipt so retrying never pays twice.
      for (const part of before.unfinished) {
        const points = Math.min(
          remaining,
          before.thresholds.at(-1) - before.progress[part],
        );
        if (points <= 0) break;
        const level = rankAt(before.progress[part] + points, before.thresholds);
        awards.push({
          part,
          points,
          level,
          upgraded: before.build[part] < level,
        });
        remaining -= points;
      }
      const parts = awards.flatMap(({ part, points }) =>
        build.generation > 3 ? part + ':' + points : Array(points).fill(part),
      );
      // A fully tuned car still earns a parts point for each city.
      if (!parts.length) parts.push('engine');
      db.write(receipt, [build.id, build.generation, ...parts].join('.'));
      const earned = awards.reduce((sum, award) => sum + award.points, 0);
      return {
        awards,
        reachedGoal:
          before.total < before.rebuildCost &&
          before.total + earned >= before.rebuildCost,
      };
    },
    rebuild(car, generation, perk) {
      const current = state(car);
      if (
        !owns(car) ||
        current.build.generation !== generation ||
        !current.choices.includes(perk)
      )
        return false;
      if (generation >= 3) {
        const ranks = { ...baseRanks, ...current.build.ranks };
        ranks[perk]++;
        return db.commit(car + '.ranks', JSON.stringify(ranks));
      }
      // Stage both preferences out of sight. Only the final receipt activates
      // the next generation. A retry overwrites any interrupted staging.
      const group = car + '.' + (generation + 1) + '.';
      const specialty = perk === 'draftKit' ? current.build.specialty : perk;
      return (
        db.commit(group + 'chain', CHAIN_PERKS[perk]) &&
        db.commit(group + 'specialty', specialty) &&
        db.commit(car + '.rebuild.' + generation, perk)
      );
    },
  };
}
