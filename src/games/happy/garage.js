import { profileStorage } from './profile-storage.js';

export const CARS = ['roadster', 'sprint'];
export const PARTS = ['steering', 'acceleration'];
export const SPECIALTIES = ['slalom', 'launch'];
export const THRESHOLDS = [0, 1, 3, 6];
export const starterBuild = Object.freeze({
  id: 'roadster',
  steering: 0,
  acceleration: 0,
  specialty: 'standard',
  generation: 0,
});

const rankAt = (progress) =>
  THRESHOLDS.filter((cost) => cost <= progress).length - 1;

export function createGarage(storage, rally) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.garage.v1.');
  function owns(car) {
    return (
      car === 'roadster' ||
      (car === 'sprint' && rally.stamped('SHIBUYA') && rally.stamped('CHOFU'))
    );
  }
  function active() {
    const car = db.read('selected');
    return owns(car) ? car : 'roadster';
  }
  function state(car = active()) {
    const unlocks = [0, 1]
      .map((round) => db.read(car + '.rebuild.' + round))
      .filter((perk) => SPECIALTIES.includes(perk));
    const generation = unlocks.length;
    const progress = { steering: 0, acceleration: 0 };
    const group = car + '.' + generation + '.';
    for (const key of db.keys('clear.')) {
      const value = db.read(key);
      if (value?.startsWith(group)) {
        const part = value.slice(group.length);
        if (PARTS.includes(part)) progress[part]++;
      }
    }
    const selected = db.read(car + '.specialty');
    const build = {
      id: car,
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
    const preference = db.read(car + '.target');
    const target = unfinished.includes(preference) ? preference : unfinished[0];
    return { build, progress, unlocks, target };
  }
  return {
    owns,
    active,
    state,
    select(car) {
      if (owns(car)) db.write('selected', car);
    },
    target(car, part) {
      if (owns(car) && PARTS.includes(part)) db.write(car + '.target', part);
    },
    specialize(car, perk) {
      if (owns(car) && state(car).unlocks.includes(perk))
        db.write(car + '.specialty', perk);
    },
    clear(build, driveId, index) {
      if (!owns(build.id)) return null;
      const before = state(build.id);
      const receipt = 'clear.' + driveId + '.' + index;
      if (
        !before.target ||
        before.build.generation !== build.generation ||
        db.read(receipt)
      )
        return null;
      db.write(receipt, [build.id, build.generation, before.target].join('.'));
      const part = before.target;
      const level = rankAt(before.progress[part] + 1);
      return { part, level, upgraded: before.build[part] < level };
    },
    rebuild(car, generation, perk) {
      const current = state(car);
      if (
        !owns(car) ||
        current.target ||
        current.build.generation !== generation ||
        !SPECIALTIES.includes(perk) ||
        current.unlocks.includes(perk)
      )
        return false;
      db.write(car + '.rebuild.' + generation, perk);
      db.write(car + '.specialty', perk);
      return true;
    },
  };
}
