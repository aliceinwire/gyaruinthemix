// Cruise and boost ratings and their gains per tuning level are in km/h.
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
};
export const MAX_ENGINE_LEVEL = 10;
export const upgradePrice = (level) => 1 + Math.floor(level / 3);

export function engineSpeeds(id, level, gearing = 0) {
  const { cruise, boost, gains } = ENGINES[id];
  return {
    cruise: cruise + gains[0] * level + gearing,
    boost: boost + gains[1] * level + gearing,
  };
}

export const slingshotSpeed = (boost) => Math.max(535, boost + 60);
