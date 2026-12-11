import { ALL_CITIES, cityNamed, sceneForStage } from './itinerary.js';

const prefix = 'gyaruinthemix.happy.rally.v1.';
export const stock = { tune: 'stock', capacity: 0 };
export const trialStart = cityNamed('SHINJUKU').index;
export const trialFinish = cityNamed('KAWASAKI').index;
const names = ALL_CITIES.map(({ name }) => name);

export function createRally(storage) {
  const values = new Map();
  const unsaved = new Set();
  function read(key) {
    if (unsaved.has(key)) return values.get(key);
    try {
      const value = storage?.getItem(prefix + key);
      if (storage && value == null) values.delete(key);
      if (value != null) values.set(key, value);
    } catch {}
    return values.get(key);
  }
  function write(key, value) {
    values.set(key, value);
    try {
      storage?.setItem(prefix + key, value);
      unsaved.delete(key);
    } catch {
      unsaved.add(key);
    }
  }
  const stamped = (name) => read('stamp.' + name) === '1';
  const rebuilt = () => read('rebuild') === '1';
  const marks = () => {
    const group = rebuilt() ? 'rebuilt.' : 'base.';
    return names.filter((name) => read(group + name) === '1').length;
  };
  function stamp(name) {
    if (names.includes(name) && !stamped(name)) write('stamp.' + name, '1');
  }
  function capacity() {
    const count = marks();
    return rebuilt() ? (count ? 36 : 27) : count >= 3 ? 36 : count ? 27 : 18;
  }
  function equipment() {
    const pref = read('tune');
    if (!pref || pref === 'stock' || names.filter(stamped).length < 3)
      return stock;
    const tune = rebuilt()
      ? pref === 'traffic'
        ? 'traffic'
        : 'touring'
      : 'base';
    return { tune, capacity: capacity() };
  }
  const trialKey = (name, tank) =>
    'trial.' + [name, tank.tune, tank.capacity].join('.');
  const trialBest = (name, tank) => Number(read(trialKey(name, tank))) || 0;
  return {
    trialBest,
    stamped,
    stamp,
    rebuilt,
    marks,
    equipment,
    capacity,
    get cities() {
      return names.filter(stamped);
    },
    select(tune) {
      if (
        ['stock', ...(rebuilt() ? ['touring', 'traffic'] : ['base'])].includes(
          tune,
        )
      )
        write('tune', tune);
    },
    rebuild() {
      if (rebuilt() || marks() < 3) return false;
      write('rebuild', '1');
      return true;
    },
    importJourney(run) {
      for (const row of run.ledger.cities) {
        if (row) stamp(sceneForStage(row.index, run.routeChoices).name);
      }
    },
    complete(result, tank) {
      stamp(result.name);
      if (result.reserveUsed && tank.capacity)
        write((tank.tune === 'base' ? 'base.' : 'rebuilt.') + result.name, '1');
    },
    async finishTrial(name, tank, seconds, locks) {
      const key = trialKey(name, tank);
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

export function makeTank(spec = stock, saved) {
  const valid = saved?.tune === spec.tune && saved.capacity === spec.capacity;
  return {
    ...spec,
    charge: valid && [1, 2].includes(saved.charge) ? saved.charge : 0,
    used: false,
  };
}
export function chargeTank(tank) {
  if (tank.capacity) tank.charge = Math.min(2, tank.charge + 1);
}
