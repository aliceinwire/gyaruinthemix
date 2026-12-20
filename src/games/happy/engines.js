// The two speed columns are normal driving and driver-controlled boost, in km/h.
export const ENGINES = {
  stock: { name: '1.6 I4', price: 0, cruise: 340, boost: 425, gains: [2, 2] },
  gt: { name: '2.4 GT', price: 3, cruise: 355, boost: 433, gains: [5, 3] },
  turbo: {
    name: '2.0 Turbo',
    price: 6,
    cruise: 348,
    boost: 450,
    gains: [3, 4],
  },
  v6: { name: '3.2 V6', price: 12, cruise: 360, boost: 442, gains: [4, 4] },
};
export const MAX_ENGINE_LEVEL = 10;
const upgradePrice = (level) => 1 + Math.floor(level / 3);

export function engineSpeeds(id, level) {
  const { cruise, boost, gains } = ENGINES[id];
  return {
    cruise: cruise + gains[0] * level,
    boost: boost + gains[1] * level,
  };
}

// Earnings come from city receipts. Deriving spend from owned levels keeps a
// purchase, its price and the installed engine together in a single save.
export function readEngines(value, earned) {
  const initial = { fitted: 'stock', levels: { stock: 0 }, points: earned };
  if (!value) return initial;
  try {
    const { fitted, levels } = JSON.parse(value);
    if (
      typeof fitted !== 'string' ||
      !Object.hasOwn(ENGINES, fitted) ||
      !Object.hasOwn(levels, fitted) ||
      !Object.hasOwn(levels, 'stock')
    )
      return initial;
    let points = earned;
    for (const [id, level] of Object.entries(levels)) {
      if (
        !Object.hasOwn(ENGINES, id) ||
        !Number.isInteger(level) ||
        level < 0 ||
        level > MAX_ENGINE_LEVEL
      )
        return initial;
      points -= ENGINES[id].price;
      for (let i = 0; i < level; i++) points -= upgradePrice(i);
    }
    if (points >= 0) return { fitted, levels, points };
  } catch {}
  return initial;
}

export function engineOffer({ fitted, levels }, id) {
  if (!Object.hasOwn(levels, id))
    return { action: 'buyEngine', cost: ENGINES[id].price };
  if (id !== fitted) return { action: 'fitEngine', cost: 0 };
  if (levels[id] === MAX_ENGINE_LEVEL) return { action: 'maxEngine', cost: 0 };
  return { action: 'upgradeEngine', cost: upgradePrice(levels[id]) };
}

export function changeEngine(current, id, expected) {
  // A stale buy or swap must never turn into a paid upgrade in a second tab.
  if (
    typeof id !== 'string' ||
    !Object.hasOwn(ENGINES, id) ||
    current.fitted !== expected?.fitted ||
    !expected.levels ||
    current.levels[id] !== expected.levels[id]
  )
    return null;
  const { action, cost } = engineOffer(current, id);
  if (action === 'maxEngine' || cost > current.points) return null;
  const levels = { ...current.levels };
  if (action === 'buyEngine') levels[id] = 0;
  if (action === 'upgradeEngine') levels[id]++;
  return { fitted: id, levels };
}
