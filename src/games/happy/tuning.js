// Keep the original two slots first for saved targets and split times.
export const EXTRA_PARTS = ['brakes', 'armor', 'recharge', 'chainWindow'];
export const PARTS = ['steering', 'acceleration', ...EXTRA_PARTS];
export const baseLevels = Object.freeze(
  Object.fromEntries(PARTS.map((part) => [part, 0])),
);

export const brakeBonus = (level = 0) => 20 * level;
export const boostRecovery = (level = 0) => 9 + 2 * level;
export const boostDrain = (level = 0) => 27 - 3 * level;
export const linkSeconds = (level = 0) => 1 + level / 5;
export const impactDamage = (damage, armor = 0) => Math.max(1, damage - armor);
