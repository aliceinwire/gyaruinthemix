import {
  ENGINES,
  MAX_ENGINE_LEVEL,
  engineSpeeds,
  slingshotSpeed,
} from './engines.js';

// A tire purchase fits one axle. The front pair affects turn-in, the rear
// pair puts power down. Both can affect braking and off-road speed loss.
const tires = {
  stock: { price: 0, front: {}, rear: {} },
  sport: {
    price: 2,
    cars: ['roadster', 'sprint', 'comet'],
    front: { steering: 12, braking: 5 },
    rear: { acceleration: 6, braking: 4 },
  },
  endurance: {
    price: 3,
    cars: ['roadster', 'comet'],
    front: { steering: 4, braking: 14 },
    rear: { acceleration: 3, braking: 10 },
  },
  semiSlick: {
    price: 4,
    cars: ['roadster', 'sprint'],
    front: { steering: 20, braking: 8, shoulder: 15 },
    rear: { acceleration: 12, braking: 4, shoulder: 15 },
  },
  gravel: {
    price: 3,
    cars: ['sprint'],
    front: { steering: -4, shoulder: -35 },
    rear: { acceleration: 3, shoulder: -35 },
  },
  slick: {
    price: 5,
    cars: ['comet'],
    front: { steering: 22, braking: 10, shoulder: 30 },
    rear: { acceleration: 15, shoulder: 30 },
  },
};
const axle = (side) =>
  Object.fromEntries(
    Object.entries(tires).map(([id, tire]) => [
      id,
      { price: tire.price, cars: tire.cars, stats: tire[side] },
    ]),
  );
const standard = { price: 0, stats: {} };
export const CATALOG = {
  engine: ENGINES,
  front: axle('front'),
  rear: axle('rear'),
  gearbox: {
    stock: standard,
    shortRatio: {
      price: 3,
      cars: ['roadster', 'sprint'],
      stats: { acceleration: 18, speed: -10 },
    },
    closeRatio: {
      price: 5,
      cars: ['roadster'],
      stats: { acceleration: 10, speed: 5 },
    },
    overdriveGear: {
      price: 5,
      cars: ['sprint', 'comet'],
      stats: { acceleration: -15, speed: 15 },
    },
    sequential: {
      price: 7,
      cars: ['comet'],
      stats: { acceleration: 14, speed: 10 },
    },
  },
  suspension: {
    stock: standard,
    coilovers: {
      price: 3,
      cars: ['roadster', 'sprint'],
      stats: { steering: 14, shoulder: 10 },
    },
    sportDampers: {
      price: 4,
      cars: ['roadster', 'comet'],
      stats: { steering: 6, braking: 10 },
    },
    rallySprings: {
      price: 4,
      cars: ['sprint'],
      stats: { braking: 8, shoulder: -20 },
    },
    adaptive: {
      price: 6,
      cars: ['comet'],
      stats: { steering: 14, braking: 8 },
    },
  },
};
export const SLOTS = Object.keys(CATALOG);
const hardware = SLOTS.filter((slot) => slot !== 'engine');

export function fits(car, slot, id) {
  return (
    typeof slot === 'string' &&
    typeof id === 'string' &&
    Object.hasOwn(CATALOG, slot) &&
    Object.hasOwn(CATALOG[slot], id) &&
    (id === 'stock' || CATALOG[slot][id].cars.includes(car))
  );
}

export function partStats(fitted) {
  const stats = {
    steering: 0,
    braking: 0,
    acceleration: 0,
    shoulder: 0,
    speed: 0,
  };
  for (const slot of hardware) {
    for (const [name, value] of Object.entries(
      CATALOG[slot][fitted[slot]].stats,
    ))
      stats[name] += value;
  }
  return stats;
}

export function equipment({ fitted, level }) {
  const stats = partStats(fitted);
  const id = fitted.engine;
  const build = {};
  if (hardware.some((slot) => fitted[slot] !== 'stock'))
    build.parts = {
      ...stats,
      key: hardware.map((slot) => fitted[slot]).join('.'),
    };
  if (id !== 'stock' || level || stats.speed)
    build.engine = { id, level, ...engineSpeeds(id, level, stats.speed) };
  return build;
}

// Road saves must also accept a fully tuned engine during a rival pass.
export const MAX_ROAD_SPEED = slingshotSpeed(
  Math.max(
    ...Object.keys(ENGINES).map(
      (id) => engineSpeeds(id, MAX_ENGINE_LEVEL).boost,
    ),
  ) +
    Math.max(
      ...Object.values(CATALOG.gearbox).map((gear) => gear.stats.speed ?? 0),
    ),
);
