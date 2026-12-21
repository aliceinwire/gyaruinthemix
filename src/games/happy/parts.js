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
  wet: {
    price: 6,
    cars: ['roadster', 'sprint'],
    front: { steering: 9, braking: 16, shoulder: -15 },
    rear: { acceleration: 5, braking: 13, shoulder: -15 },
  },
  radial: {
    price: 8,
    cars: ['sprint', 'comet'],
    front: { steering: 7, braking: 23, shoulder: 18 },
    rear: { acceleration: 26, braking: -5, shoulder: 20 },
  },
  qualifying: {
    price: 10,
    cars: ['roadster', 'comet'],
    front: { steering: 32, braking: 14, shoulder: 28 },
    rear: { acceleration: 19, braking: 12, shoulder: 28 },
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
    sportSix: {
      price: 9,
      cars: ['roadster', 'sprint', 'comet'],
      stats: { speedPercent: 12, acceleration: 8 },
    },
    raceSeven: {
      price: 15,
      cars: ['roadster', 'sprint'],
      stats: { speedPercent: 25, acceleration: -10 },
    },
    dualClutch: {
      price: 18,
      cars: ['comet'],
      stats: { speedPercent: 25, acceleration: 4 },
    },
    topSpeed: {
      price: 26,
      cars: ['roadster', 'sprint', 'comet'],
      stats: { speedPercent: 40, acceleration: -36 },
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
    track: {
      price: 9,
      cars: ['roadster', 'comet'],
      stats: { steering: 26, braking: 14, shoulder: 18 },
    },
    longTravel: {
      price: 8,
      cars: ['sprint'],
      stats: { steering: 15, braking: 6, shoulder: -16 },
    },
  },
  brakeKit: {
    stock: standard,
    vented: {
      price: 4,
      cars: ['roadster', 'sprint', 'comet'],
      stats: { braking: 20 },
    },
    fourPiston: {
      price: 8,
      cars: ['roadster', 'sprint'],
      stats: { braking: 38, steering: 5 },
    },
    sixPiston: {
      price: 10,
      cars: ['comet'],
      stats: { braking: 50, acceleration: -4 },
    },
    ceramic: {
      price: 16,
      cars: ['roadster', 'sprint', 'comet'],
      stats: { braking: 65, acceleration: 4 },
    },
  },
};
// Keep the garage controls paired and the record key in its original order.
export const SLOTS = [
  'engine',
  'gearbox',
  'front',
  'rear',
  'suspension',
  'brakeKit',
];
const hardware = Object.keys(CATALOG).filter((slot) => slot !== 'engine');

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
      stats[name] = (stats[name] ?? 0) + value;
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
      // Keep existing time trial records when the new brake slot is stock.
      key: hardware
        .filter((slot) => slot !== 'brakeKit' || fitted[slot] !== 'stock')
        .map((slot) => fitted[slot])
        .join('.'),
    };
  if (id !== 'stock' || level || stats.speed || stats.speedPercent)
    build.engine = { id, level, ...engineSpeeds(id, level, stats) };
  return build;
}

// Road saves must also accept a fully tuned engine during a rival pass.
export const MAX_ROAD_SPEED = slingshotSpeed(
  Math.max(
    ...Object.keys(ENGINES).flatMap((id) =>
      Object.values(CATALOG.gearbox).map(
        (gear) => engineSpeeds(id, MAX_ENGINE_LEVEL, gear.stats).boost,
      ),
    ),
  ),
);
