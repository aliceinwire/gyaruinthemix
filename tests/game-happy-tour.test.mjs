import assert from 'node:assert/strict';
import test from 'node:test';
import { createGarage } from '../src/games/happy/garage.js';
import { cityNamed, DRIVE_CITIES } from '../src/games/happy/itinerary.js';
import { stepRival, tourRivals } from '../src/games/happy/rivals.js';
import { createRun } from '../src/games/happy/simulation.js';
import { createTour } from '../src/games/happy/tour.js';
import { RIVALS } from '../src/games/happy/rival-roster.js';

const wins = (count) => Object.fromEntries(RIVALS.map(({ id }) => [id, count]));

function storage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index],
    setItem: (key, value) => map.set(key, value),
    getItem: (key) => map.get(key) ?? null,
  };
}

test('old garage wins count once per rival and city across cars, retries and reloads', () => {
  const db = storage();
  const garage = createGarage(db, { stamped: () => true });
  garage.winRival('roadster', 'SHINJUKU', 'miki');
  garage.winRival('sprint', 'SHINJUKU', 'miki');
  garage.winRival('sprint', 'CHOFU', 'miki');
  const tour = createTour(db);
  assert.deepEqual(tour.state().wins, { ...wins(0), miki: 2 });
  assert.equal(tour.equip('miki'), false);
  assert.equal(tour.win('SHINJUKU', 'miki'), false);
  assert.equal(tour.win('KAWASAKI', 'miki'), true);
  assert.equal(tour.win('YOKOHAMA', 'miki'), false);
  assert.equal(tour.win('SHINJUKU', 'aya'), true);
  assert.equal(tour.state().livery, 'miki');
  assert.deepEqual(createTour(db).state(), tour.state());
  assert.equal(garage.state('roadster').wins, 1);
});

test('new paint only auto-equips until the player chooses a livery or stock', () => {
  const db = storage();
  const tour = createTour(db);
  for (const city of ['SHINJUKU', 'SHIBUYA', 'KAWASAKI'])
    tour.win(city, 'miki');
  assert.equal(tour.equip('stock'), true);
  for (const city of ['YOKOHAMA', 'KAMAKURA', 'HAKONE']) tour.win(city, 'aya');
  assert.equal(createTour(db).state().livery, 'stock');
  assert.equal(tour.equip('miki'), true);
  for (const city of ['MISHIMA', 'NUMAZU', 'SHIZUOKA']) tour.win(city, 'rin');
  assert.deepEqual(tour.state().liveries, ['miki', 'aya', 'rin']);
  assert.equal(createTour(db).state().livery, 'miki');
});

test('every new city win invites a challenger until all eleven can earn their colors', () => {
  const db = storage();
  const tour = createTour(db);
  const garage = createGarage(db);
  const next = (city) => tour.lineup(garage.rivals(), city).preferred?.id;
  assert.equal(next('SHINJUKU'), 'miki');
  const stops = DRIVE_CITIES.filter((city) => city.code).slice(
    0,
    RIVALS.length * 3,
  );
  for (const [i, { name: city }] of stops.entries()) {
    const id = next(city);
    if (i < RIVALS.length) assert.equal(id, RIVALS[i].id);
    assert.ok(garage.winRival('roadster', city, id));
    assert.ok(tour.win(city, id, true));
  }
  assert.deepEqual(tour.state().wins, wins(3));
  for (const { id } of RIVALS) {
    garage.preferRival(id);
    assert.equal(garage.rivals().preferred.id, id);
    assert.ok(tour.equip(id));
    assert.equal(createTour(db).state().livery, id);
  }
  garage.preferRival('tour');
  assert.equal(next('SHIZUOKA'), undefined);
  assert.equal(tour.state().ending, 'rivalQueens');
  for (const city of ['NAGOYA', 'UJI', 'ONOMICHI', 'KAGOSHIMA'])
    tour.burst(city);
  assert.equal(createTour(db).state().ending, 'perfectTour');
});

test('automatic challengers respect manual choices, earlier victories and fork timing', () => {
  const tour = createTour();
  tour.win('SHINJUKU', 'miki');
  tour.win('SHIBUYA', 'aya');
  const roster = tourRivals(1);
  const manual = tourRivals(1, 'miki');
  assert.equal(tour.lineup(manual, 'SHINJUKU'), manual);
  const run = createRun();
  const road = cityNamed('SHINJUKU');
  run.rivals = tour.lineup(roster, road.name);
  assert.equal(run.rivals.preferred.id, 'aya');
  assert.equal(roster.preferred, undefined);
  run.progress = road.start + 2;
  stepRival(run, road, { phase: 'road' }, 1, 1 / 60);
  assert.equal(run.duel, null);
  run.routeChoices['shinjuku-cities'] = 1;
  run.progress = road.start + 6.1;
  stepRival(run, road, { phase: 'road' }, 1, 1 / 60);
  assert.equal(run.duel.rival.id, 'aya');
});

test('both sides of each fork share one title and four later regions still earn the championship', () => {
  const tour = createTour();
  for (const [alternate, regular, key] of [
    ['SHIMADA', 'FUJIEDA', 'tokai'],
    ['AKASHI', 'HIMEJI', 'kansai'],
    ['ONOMICHI', 'FUKUYAMA', 'chugoku'],
    ['HITA', 'KURUME', 'kyushu'],
    ['CHOFU', 'SHIBUYA', 'tokyo'],
    ['KAMAKURA', 'FUJISAWA', 'kanagawa'],
  ]) {
    assert.equal(tour.burst(alternate), key);
    assert.equal(tour.burst(regular), null);
    if (key === 'chugoku') assert.equal(tour.state().ending, 'sunset');
    if (key === 'kyushu') assert.equal(tour.state().ending, 'regionChampions');
  }
  assert.equal(tour.burst('UJI'), null);
  assert.equal(tour.state().regions.length, 6);
});

test('unrecognized opponents, unknown cities and island transfers cannot grant tour rewards', () => {
  const tour = createTour();
  assert.equal(tour.win('CHOFU', 'unknown'), false);
  for (const city of ['NAHA', 'ISHIGAKI', 'unknown']) {
    assert.equal(tour.win(city, 'miki'), false);
    assert.equal(tour.burst(city), null);
  }
  assert.deepEqual(tour.state(), {
    wins: wins(0),
    liveries: [],
    slingshots: [],
    livery: 'stock',
    regions: [],
    ending: 'sunset',
  });
});

test('all paint and regions still leave a slingshot goal on fresh roads', () => {
  const db = storage();
  const tour = createTour(db);
  for (const [id, cities] of Object.entries({
    miki: ['SHINJUKU', 'SHIBUYA', 'KAWASAKI'],
    aya: ['YOKOHAMA', 'KAMAKURA', 'ATSUGI'],
    rin: ['ODAWARA', 'HAKONE', 'MISHIMA'],
  }))
    for (const city of cities) tour.win(city, id);
  for (const city of ['SHINJUKU', 'ATSUGI', 'MISHIMA', 'KYOTO'])
    tour.burst(city);
  assert.equal(tour.state().ending, 'regionChampions');
  const roster = tourRivals(3);
  tour.win('OSAKA', 'miki', true);
  tour.win('KOBE', 'rin', true);
  const next = createTour(db);
  assert.equal(next.lineup(roster, 'AKASHI').preferred.id, 'aya');
  assert.equal(next.lineup(tourRivals(3, 'rin'), 'AKASHI').preferred.id, 'rin');
  assert.deepEqual(next.state().slingshots, ['miki', 'rin']);
  assert.equal(next.win('AKASHI', 'aya', true), false);
  assert.equal(createTour(db).state().ending, 'perfectTour');
  assert.equal(next.lineup(roster, 'OKAYAMA').preferred.id, 'yui');
  assert.equal(next.lineup(tourRivals(2), 'OKAYAMA').preferred, undefined);
});
