import { cityNamed } from './itinerary.js';
import { RIVALS, TITLE_WINS, tourRivals } from './rivals.js';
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
        const part = value.slice(group.length);
        if (PARTS.includes(part)) progress[part]++;
      }
    }
    const selected = db.read(car + '.specialty');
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
    const preference = db.read(car + '.target');
    const target = unfinished.includes(preference) ? preference : unfinished[0];
    const choices = target
      ? []
      : SPECIALTIES.filter((perk) => !unlocks.includes(perk));
    if (wins >= TITLE_WINS && !draftKit) choices.push('draftKit');
    return { build, progress, unlocks, target, wins, choices };
  }
  return {
    owns,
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
        current.build.generation !== generation ||
        !current.choices.includes(perk)
      )
        return false;
      db.write(car + '.rebuild.' + generation, perk);
      if (perk !== 'draftKit') db.write(car + '.specialty', perk);
      return true;
    },
  };
}
