import { CARS } from './garage.js';
import { cityNamed } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { ORIGINAL_RIVALS, RIVALS } from './rival-roster.js';

export const LIVERY_WINS = 3;
export const REGION_GOAL = 4;

// Both exits of a junction share the same stage index.
const regions = [
  ['tokyo', 'SHIBUYA'],
  ['kanagawa', 'HAKONE'],
  ['tokai', 'NAGOYA'],
  ['kansai', 'HIMEJI'],
  ['chugoku', 'SHIMONOSEKI'],
  ['kyushu', 'KAGOSHIMA'],
].map(([name, last]) => ({ name, end: cityNamed(last).index }));

export const REGION_NAMES = regions.map(({ name }) => name);

function regionFor(city) {
  const index = cityNamed(city)?.index;
  if (cityNamed(city)?.region) return;
  return regions.find(({ end }) => index <= end)?.name;
}

function canRace(city) {
  // These two stops are transfers in the original tour and roads in Okinawa.
  if (city === 'okinawa/NAHA' || city === 'okinawa/ISHIGAKI') return true;
  return (
    city !== 'NAKANO' && Boolean(cityNamed(city)?.region || regionFor(city))
  );
}

export function createTour(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.tour.v1.');

  function progress() {
    const wins = Object.fromEntries(RIVALS.map(({ id }) => [id, 0]));
    for (const key of db.keys('win.')) {
      const [, id, city, extra] = key.split('.');
      if (
        extra === undefined &&
        Object.hasOwn(wins, id) &&
        canRace(city) &&
        db.read(key) === '1'
      )
        wins[id] = Math.min(LIVERY_WINS, wins[id] + 1);
    }
    return wins;
  }

  function credit(wins, city, id) {
    if (!canRace(city)) return false;
    if (!Object.hasOwn(wins, id) || wins[id] >= LIVERY_WINS) return false;
    const key = 'win.' + id + '.' + city;
    if (db.read(key) === '1') return false;
    db.write(key, '1');
    wins[id]++;
    if (wins[id] === LIVERY_WINS) db.write('latest', id);
    return true;
  }

  // Credit earlier garage victories once per challenger and city across both cars.
  const garage = profileStorage(storage, 'gyaruinthemix.happy.garage.v1.');
  const previous = progress();
  for (const key of garage.keys('rival.')) {
    const [, car, city, extra] = key.split('.');
    if (extra === undefined && CARS.includes(car))
      credit(previous, city, garage.read(key));
  }

  function regionsWon() {
    return REGION_NAMES.filter((name) => db.read('region.' + name) === '1');
  }

  function state() {
    const wins = progress();
    const liveries = Object.keys(wins).filter((id) => wins[id] === LIVERY_WINS);
    const selected = db.read('selected') ?? db.read('latest');
    const titles = regionsWon();
    const slingshots = Object.keys(wins).filter(
      (id) => db.read('sling.' + id) === '1',
    );
    // Keep the existing sunset photos and their original three drivers.
    const rivalsWon = ORIGINAL_RIVALS.every(({ id }) => liveries.includes(id));
    const champion = titles.length >= REGION_GOAL;
    return {
      wins,
      liveries,
      slingshots,
      livery: liveries.includes(selected) ? selected : 'stock',
      regions: titles,
      ending: champion
        ? rivalsWon &&
          ORIGINAL_RIVALS.every(({ id }) => slingshots.includes(id))
          ? 'perfectTour'
          : 'regionChampions'
        : rivalsWon
          ? 'rivalQueens'
          : 'sunset',
    };
  }

  return {
    win(city, id, slingshot = false, region) {
      if (region === 'okinawa' && (city === 'NAHA' || city === 'ISHIGAKI'))
        city = 'okinawa/' + city;
      const wins = progress();
      // A successful slingshot still counts after the paint has unlocked.
      if (slingshot && canRace(city) && Object.hasOwn(wins, id))
        db.write('sling.' + id, '1');
      return credit(wins, city, id);
    },
    state,
    champion: () => regionsWon().length >= REGION_GOAL,
    burst(city) {
      const name = regionFor(city);
      if (!name || db.read('region.' + name) === '1') return null;
      db.write('region.' + name, '1');
      return name;
    },
    equip(id) {
      if (id !== 'stock' && !state().liveries.includes(id)) return false;
      db.write('selected', id);
      return true;
    },
    lineup(lineup, city, wins = progress()) {
      if (lineup.preferred) return lineup;
      // Finish any remaining original slingshots before rotating through
      // new paint rewards. Manual opponent choices always take priority.
      if (
        canRace(city) &&
        ORIGINAL_RIVALS.every(({ id }) => wins[id] === LIVERY_WINS)
      ) {
        const original = lineup.invited.find(
          (r) =>
            ORIGINAL_RIVALS.includes(r) && db.read('sling.' + r.id) !== '1',
        );
        if (original) return { ...lineup, preferred: original };
      }
      const preferred = lineup.invited
        .filter(
          ({ id }) =>
            wins[id] < LIVERY_WINS && db.read('win.' + id + '.' + city) !== '1',
        )
        .sort((a, b) => wins[a.id] - wins[b.id])[0];
      if (preferred) return { ...lineup, preferred };
      const pending = lineup.invited.filter(
        ({ id }) => db.read('sling.' + id) !== '1',
      );
      if (
        pending.length &&
        canRace(city) &&
        lineup.invited.every(({ id }) => wins[id] === LIVERY_WINS)
      )
        return {
          ...lineup,
          preferred: pending[cityNamed(city).index % pending.length],
        };
      return lineup;
    },
  };
}
