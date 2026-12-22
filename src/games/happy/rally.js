import { profileStorage } from './profile-storage.js';
import { ENGINE_STEPS } from './engines.js';
import { EXTRA_PARTS } from './tuning.js';
import { DRIVE_CITIES, cityNamed, sceneForStage } from './itinerary.js';

const prefix = 'gyaruinthemix.happy.rally.v1.';
export const stock = { tune: 'stock', capacity: 0 };
export const trialStart = cityNamed('SHINJUKU').index;
export const trialFinish = cityNamed('KAWASAKI').index;
const names = DRIVE_CITIES.map(({ name }) => name);

export function createRally(storage) {
  const { read, write, keys } = profileStorage(storage, prefix);
  const stamped = (name) => read('stamp.' + name) === '1';
  function stamp(name) {
    if (names.includes(name) && !stamped(name)) write('stamp.' + name, '1');
  }
  const trialKey = (name, tank, build) => {
    // Retain the old keys until a new part actually affects a time.
    const levels = EXTRA_PARTS.map((part) => build?.[part] ?? 0);
    const extra = levels.some(Boolean);
    const original =
      !build ||
      (build.id === 'roadster' &&
        !extra &&
        !build.engine &&
        !build.parts &&
        !build.steering &&
        !build.acceleration &&
        build.specialty === 'standard');
    const key = 'trial.' + [name, tank.tune, tank.capacity].join('.');
    return original
      ? key
      : [
          key,
          build.id,
          build.steering,
          build.acceleration,
          build.specialty,
          ...(extra ? levels : []),
          ...(build.engine
            ? [
                'engine',
                build.engine.id,
                build.engine.level % ENGINE_STEPS === 0
                  ? build.engine.level / ENGINE_STEPS
                  : 'lv' + build.engine.level,
              ]
            : []),
          ...(build.parts ? ['parts', build.parts.key] : []),
        ].join('.');
  };
  const trialBest = (name, tank, build) =>
    Number(read(trialKey(name, tank, build))) || 0;
  return {
    trialBest,
    carBest(exit, car) {
      const times = keys('trial.' + exit + '.')
        .filter((key) => (key.split('.')[4] || 'roadster') === car)
        .map((key) => Number(read(key)))
        .filter((time) => time > 0);
      return times.length ? Math.min(...times) : 0;
    },
    stamped,
    stamp,
    get cities() {
      return names.filter(stamped);
    },
    importJourney(run) {
      if (run.drive) {
        for (const row of run.drive.rows)
          if (row.name !== 'EARLIER SAVE') stamp(row.name);
        return;
      }
      for (const row of run.ledger.cities) {
        if (row) stamp(sceneForStage(row.index, run.routeChoices).name);
      }
    },
    async finishTrial(name, tank, seconds, locks, build) {
      const key = trialKey(name, tank, build);
      const update = () => {
        const previous = Number(read(key));
        const best = previous > 0 ? Math.min(previous, seconds) : seconds;
        write(key, String(best));
        return best;
      };
      if (locks) {
        try {
          return await locks.request(prefix + key, update);
        } catch {}
      }
      return update();
    },
  };
}

// Existing drivers can keep a tank they fitted or used. Collecting stamps
// alone never creates a tank, including when importing an old journey.
export function legacyReserve(storage) {
  const { read } = profileStorage(storage, prefix);
  const pref = read('tune');
  const rebuilt = read('rebuild') === '1';
  if (!pref && !rebuilt) return;
  const group = rebuilt ? 'rebuilt.' : 'base.';
  const marks = names.filter((name) => read(group + name) === '1').length;
  if (!rebuilt && !marks && pref !== 'base') return;
  const level = rebuilt ? (marks ? 3 : 2) : marks >= 3 ? 3 : marks ? 2 : 1;
  const tune =
    !pref || pref === 'stock'
      ? 'stock'
      : !rebuilt
        ? 'base'
        : pref === 'traffic'
          ? 'traffic'
          : 'touring';
  return { level, tune };
}

const upgrades = [
  { capacity: 18, price: 5 },
  { capacity: 27, price: 8 },
  { capacity: 36, price: 12 },
  { capacity: 48, price: 18 },
  { capacity: 64, price: 24 },
  { capacity: 80, price: 32 },
  { capacity: 100, price: 45 },
];

export function reserveOffer(reserve, credits) {
  const level =
    Number.isInteger(reserve?.level) && upgrades[reserve.level - 1]
      ? reserve.level
      : 0;
  const capacity = upgrades[level - 1]?.capacity ?? 0;
  const tunes = ['stock'];
  if (level) tunes.push('base');
  if (level >= 2) tunes.push('touring', 'traffic');
  const tune = tunes.includes(reserve?.tune) ? reserve.tune : 'stock';
  return {
    credits,
    level,
    capacity,
    tunes,
    next: upgrades[level],
    spec: tune === 'stock' ? stock : { tune, capacity },
  };
}

// An upgrade in the Garage may be newer than the checkpoint. Only restore
// charge, never ownership or capacity, from a drive.
export function matchesTank(spec, saved) {
  return (
    saved?.tune === spec.tune &&
    saved.capacity <= spec.capacity &&
    upgrades.some(({ capacity }) => capacity === saved.capacity)
  );
}

export function makeTank(spec = stock, saved) {
  return {
    ...spec,
    charge:
      matchesTank(spec, saved) && [1, 2].includes(saved.charge)
        ? saved.charge
        : 0,
    used: false,
  };
}
export function chargeTank(tank) {
  if (tank.capacity) tank.charge = Math.min(2, tank.charge + 1);
}
