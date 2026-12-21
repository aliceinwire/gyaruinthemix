// Cruise, boost and the gains per ten tuning levels are in km/h.
// Base prices are also the amounts paid in garages saved before chassis pricing.
export const ENGINES = {
  stock: { name: '1.6 I4', price: 0, cruise: 340, boost: 425, gains: [2, 2] },
  gt: {
    name: '2.4 GT',
    cars: ['roadster'],
    price: 3,
    cruise: 355,
    boost: 433,
    gains: [5, 3],
  },
  turbo: {
    name: '2.0 Turbo',
    cars: ['roadster', 'sprint'],
    price: 6,
    cruise: 348,
    boost: 450,
    gains: [3, 4],
  },
  i6: {
    name: '2.6 Turbo I6',
    cars: ['comet'],
    price: 7,
    cruise: 352,
    boost: 466,
    gains: [3, 6],
  },
  v6: {
    name: '3.2 V6',
    cars: ['sprint', 'comet'],
    price: 12,
    cruise: 360,
    boost: 442,
    gains: [4, 4],
  },
  super: {
    name: '1.8 Supercharged I4',
    cars: ['roadster'],
    price: 12,
    cruise: 384,
    boost: 468,
    gains: [6, 6],
  },
  rs: {
    name: '2.0 RS Turbo',
    cars: ['sprint'],
    price: 15,
    cruise: 378,
    boost: 486,
    gains: [5, 7],
  },
  v8: {
    name: '5.0 V8',
    cars: ['comet'],
    price: 20,
    cruise: 415,
    boost: 495,
    gains: [6, 7],
  },
  twinScroll: {
    name: '2.2 Twin-Scroll I4',
    cars: ['roadster'],
    price: 21,
    cruise: 430,
    boost: 560,
    gains: [8, 12],
  },
  turboFive: {
    name: '2.5 Turbo I5',
    cars: ['sprint'],
    price: 24,
    cruise: 445,
    boost: 565,
    gains: [7, 13],
  },
  twinTurbo: {
    name: '4.0 Twin Turbo V6',
    cars: ['comet'],
    price: 27,
    cruise: 460,
    boost: 590,
    gains: [8, 12],
  },
  raceFour: {
    name: '2.4 Race I4',
    cars: ['roadster'],
    price: 32,
    cruise: 480,
    boost: 570,
    gains: [11, 9],
  },
  raceSix: {
    name: '3.0 Race V6',
    cars: ['sprint'],
    price: 35,
    cruise: 495,
    boost: 585,
    gains: [10, 9],
  },
  superEight: {
    name: '5.2 Supercharged V8',
    cars: ['comet'],
    price: 38,
    cruise: 510,
    boost: 600,
    gains: [9, 10],
  },
};
export function enginePrice(car, id) {
  return ENGINES[id].price * (car === 'comet' ? 10 : 3);
}

export const ENGINE_STEPS = 10;
export const MAX_ENGINE_LEVEL = 10 * ENGINE_STEPS;
export const upgradePrice = (level) =>
  1 + Math.floor(level / (3 * ENGINE_STEPS));

export function engineSpeeds(id, level, { speed = 0, speedPercent = 0 } = {}) {
  const { cruise, boost, gains } = ENGINES[id];
  // Scale the tuned rating once. Legacy boxes still add a fixed km/h offset.
  const geared = (rating) =>
    Math.round((rating * (100 + speedPercent)) / 100) + speed;
  // Interpolate between the original geared ratings. Each step is faster,
  // and every old level (including the maximum) keeps its exact speed.
  const stage = Math.floor(level / ENGINE_STEPS);
  const remainder = level % ENGINE_STEPS;
  function tuned(base, gain) {
    const current = geared(base + gain * stage);
    const next = geared(base + gain * (stage + 1));
    return (
      (current * ENGINE_STEPS + (next - current) * remainder) / ENGINE_STEPS
    );
  }
  return { cruise: tuned(cruise, gains[0]), boost: tuned(boost, gains[1]) };
}

export const slingshotSpeed = (boost) => Math.max(535, boost + 60);
