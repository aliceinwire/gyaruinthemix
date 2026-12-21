import {
  ENGINES,
  ENGINE_STEPS,
  MAX_ENGINE_LEVEL,
  enginePrice,
  upgradePrice,
} from './engines.js';
import { CATALOG, SLOTS, fits } from './parts.js';

const stock = () => Object.fromEntries(SLOTS.map((slot) => [slot, 'stock']));
const validLevel = (n) =>
  Number.isInteger(n) && n >= 0 && n <= MAX_ENGINE_LEVEL;
function tuningCost(level, legacyLevel) {
  let cost = 0;
  // The player already paid once per original level. Charge one point
  // tier per step only for the levels bought after migration.
  for (let i = 0; i < legacyLevel; i++) cost += upgradePrice(i * ENGINE_STEPS);
  for (let i = legacyLevel * ENGINE_STEPS; i < level; i++)
    cost += upgradePrice(i);
  return cost;
}

function purchasePrice(car, slot, id) {
  return slot === 'engine' ? enginePrice(car, id) : CATALOG[slot][id].price;
}

// Convert the engine-only shop. Retain purchases that fit this chassis,
// but only the installed engine can have a tuning level.
function fromEngines({ fitted, levels }, car) {
  if (
    typeof fitted !== 'string' ||
    !levels ||
    !Object.hasOwn(levels, 'stock') ||
    !Object.hasOwn(levels, fitted)
  )
    return null;
  const owned = [];
  let spent = 0;
  for (const [id, level] of Object.entries(levels)) {
    if (!Object.hasOwn(ENGINES, id) || !validLevel(level) || level > 10)
      return null;
    if (!fits(car, 'engine', id)) continue;
    if (id !== 'stock') owned.push('engine.' + id);
    spent += ENGINES[id].price + tuningCost(level * ENGINE_STEPS, level);
  }
  const engine = fits(car, 'engine', fitted) ? fitted : 'stock';
  return {
    fitted: { ...stock(), engine },
    owned,
    spent,
    level: engine === fitted ? levels[engine] : 0,
    revision: 0,
  };
}

export function readShop(value, earned, car) {
  const initial = {
    car,
    fitted: stock(),
    owned: [],
    legacyCount: 0,
    legacyLevel: 0,
    level: 0,
    spent: 0,
    revision: 0,
    points: earned,
  };
  if (!value) return initial;
  try {
    const data = JSON.parse(value);
    // Purchases are appended in order. Keep the original prices for the
    // items already owned when an older garage first uses chassis pricing.
    const record = data.levels ? fromEngines(data, car) : data;
    const { fitted, owned, spent, revision } = record;
    const old = !Object.hasOwn(record, 'legacyCount');
    const legacyCount = old ? owned.length : record.legacyCount;
    const legacyLevel = old ? record.level : record.legacyLevel;
    const level = old ? legacyLevel * ENGINE_STEPS : record.level;
    if (
      !Array.isArray(owned) ||
      !Number.isInteger(legacyCount) ||
      legacyCount < 0 ||
      legacyCount > owned.length ||
      !validLevel(legacyLevel) ||
      legacyLevel * ENGINE_STEPS > level ||
      (legacyLevel > 0 &&
        fitted.engine !== 'stock' &&
        !owned.slice(0, legacyCount).includes('engine.' + fitted.engine)) ||
      new Set(owned).size !== owned.length ||
      !validLevel(level) ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      !Number.isSafeInteger(spent) ||
      spent > earned
    )
      return initial;
    let minimum = tuningCost(level, legacyLevel);
    for (const [index, item] of owned.entries()) {
      const [slot, id, ...rest] = item.split('.');
      if (rest.length || id === 'stock' || !fits(car, slot, id)) return initial;
      minimum +=
        index < legacyCount
          ? CATALOG[slot][id].price
          : purchasePrice(car, slot, id);
    }
    // Existing garages predate the brake kit slot.
    if (
      !Object.hasOwn(fitted, 'brakeKit') &&
      !owned.some((item) => item.startsWith('brakeKit.'))
    )
      fitted.brakeKit = 'stock';
    if (spent < minimum || Object.keys(fitted).length !== SLOTS.length)
      return initial;
    for (const slot of SLOTS) {
      const id = fitted[slot];
      if (
        !fits(car, slot, id) ||
        (id !== 'stock' && !owned.includes(slot + '.' + id))
      )
        return initial;
    }
    return {
      car,
      fitted,
      owned,
      legacyCount,
      legacyLevel,
      level,
      spent,
      revision,
      points: earned - spent,
    };
  } catch {
    return initial;
  }
}

export function offer({ car, fitted, owned, level }, slot, id) {
  if (!fits(car, slot, id)) return null;
  if (id === fitted[slot]) {
    if (slot !== 'engine')
      return { action: 'installedPart', cost: 0, disabled: true };
    if (level === MAX_ENGINE_LEVEL)
      return { action: 'maxEngine', cost: 0, disabled: true };
    return { action: 'upgradeEngine', cost: upgradePrice(level) };
  }
  const cost =
    id === 'stock' || owned.includes(slot + '.' + id)
      ? 0
      : purchasePrice(car, slot, id);
  return {
    action: cost ? 'buyPart' : 'fitPart',
    cost,
    reset: slot === 'engine' && level > 0,
  };
}

export function changePart(current, slot, id, expected, confirmReset = false) {
  // A stale buy must never become a paid upgrade or discard newer tuning.
  if (current.car !== expected?.car || current.revision !== expected.revision)
    return null;
  const deal = offer(current, slot, id);
  if (
    !deal ||
    deal.disabled ||
    deal.cost > current.points ||
    (deal.reset && !confirmReset)
  )
    return null;
  const { fitted, owned, level, spent, revision } = current;
  const upgrade = deal.action === 'upgradeEngine';
  return {
    fitted: { ...fitted, [slot]: id },
    owned: deal.cost && !upgrade ? [...owned, slot + '.' + id] : owned,
    legacyCount: current.legacyCount,
    legacyLevel: slot === 'engine' && !upgrade ? 0 : current.legacyLevel,
    level: slot !== 'engine' ? level : upgrade ? level + 1 : 0,
    // Keep sunk tuning costs when a swap discards the old level.
    spent: spent + deal.cost,
    revision: revision + 1,
  };
}
