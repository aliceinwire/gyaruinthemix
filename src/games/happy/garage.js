import { cityNamed } from './itinerary.js';
import { RIVALS, TITLE_WINS, tourRivals } from './rivals.js';
import { profileStorage } from './profile-storage.js';

export const CARS = ['roadster', 'sprint', 'comet'];
export const PARTS = ['steering', 'acceleration'];
export const SPECIALTIES = ['slalom', 'launch'];
export const CHAIN_PERKS = {
  slalom: 'reserve',
  launch: 'overdrive',
  draftKit: 'recovery',
};
export const THRESHOLDS = [0, 1, 3, 6];
export const finishPoints = (generation, newStamp = false) =>
  1 + generation + Number(newStamp);
export const heartReach = (level) => (48 + 8 * level) / 100;
export const starterBuild = Object.freeze({
  id: 'roadster',
  steering: 0,
  acceleration: 0,
  specialty: 'standard',
  generation: 0,
});

const rankAt = (progress) =>
  THRESHOLDS.filter((cost) => cost <= progress).length - 1;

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
  function state(car = active()) {
    const rebuilds = [0, 1, 2]
      .map((round) => db.read(car + '.rebuild.' + round))
      .filter((perk) => SPECIALTIES.includes(perk) || perk === 'draftKit');
    const generation = rebuilds.length;
    const unlocks = rebuilds.filter((perk) => perk !== 'draftKit');
    const draftKit = rebuilds.includes('draftKit');
    const wins = db.keys('rival.' + car + '.').length;
    const progress = { steering: 0, acceleration: 0 };
    const group = car + '.' + generation + '.';
    for (const key of db.keys('clear.')) {
      const value = db.read(key);
      if (value?.startsWith(group)) {
        // One part per point. Original receipts already hold a single part.
        for (const part of value.slice(group.length).split('.')) {
          if (PARTS.includes(part)) progress[part]++;
        }
      }
    }
    // Earlier builds stored preferences without a generation prefix.
    const selected =
      db.read(group + 'specialty') ?? db.read(car + '.specialty');
    const build = {
      id: car,
      ...(draftKit ? { draftKit: true } : {}),
      steering: rankAt(progress.steering),
      acceleration: rankAt(progress.acceleration),
      generation,
      specialty: unlocks.includes(selected)
        ? selected
        : unlocks.at(-1) || 'standard',
    };
    const unfinished = PARTS.filter(
      (part) => build[part] < THRESHOLDS.length - 1,
    );
    // Earn once per car, including existing maxed-out saves and parked training.
    if (generation === 3 && !unfinished.length) build.crown = true;
    const preference = db.read(car + '.target');
    const auto = generation > 0 && preference === 'auto';
    const target = auto
      ? unfinished.sort((a, b) => progress[a] - progress[b])[0]
      : unfinished.includes(preference)
        ? preference
        : unfinished[0];
    const perks = rebuilds.map((perk) => CHAIN_PERKS[perk]);
    const chosen = db.read(group + 'chain') ?? db.read(car + '.chain');
    const chainPerk = perks.includes(chosen) ? chosen : perks.at(-1);
    const choices = target
      ? []
      : SPECIALTIES.filter((perk) => !unlocks.includes(perk));
    if (wins >= TITLE_WINS && !draftKit) choices.push('draftKit');
    return {
      build,
      progress,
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
      const points =
        candidate.build.generation * THRESHOLDS.at(-1) * PARTS.length +
        PARTS.reduce((n, part) => n + candidate.progress[part], 0);
      if (points < lowest) {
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
        db.write(car + '.' + build.generation + '.chain', perk);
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
        db.write(car + '.' + build.generation + '.specialty', perk);
    },
    clear(build, driveId, index, newStamp = false) {
      if (!owns(build.id)) return null;
      const before = state(build.id);
      const receipt = 'clear.' + driveId + '.' + index;
      if (
        !before.target ||
        before.build.generation !== build.generation ||
        db.read(receipt)
      )
        return null;
      const awards = [];
      let remaining = finishPoints(build.generation, newStamp);
      // Keep overflow in this same receipt so retrying never pays twice.
      const order = [
        before.target,
        ...PARTS.filter((p) => p !== before.target),
      ];
      for (const part of order) {
        const points = Math.min(
          remaining,
          THRESHOLDS.at(-1) - before.progress[part],
        );
        if (points <= 0) break;
        const level = rankAt(before.progress[part] + points);
        awards.push({
          part,
          points,
          level,
          upgraded: before.build[part] < level,
        });
        remaining -= points;
      }
      const parts = awards.flatMap(({ part, points }) =>
        Array(points).fill(part),
      );
      db.write(receipt, [build.id, build.generation, ...parts].join('.'));
      return { awards };
    },
    rebuild(car, generation, perk) {
      const current = state(car);
      if (
        !owns(car) ||
        current.build.generation !== generation ||
        !current.choices.includes(perk)
      )
        return false;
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
