// Keep the original two slots first for saved targets and split times.
export const EXTRA_PARTS = ['brakes', 'armor', 'recharge', 'chainWindow'];
export const PARTS = ['steering', 'acceleration', ...EXTRA_PARTS];
export const baseLevels = Object.freeze(
  Object.fromEntries(PARTS.map((part) => [part, 0])),
);

// Keep the original first three upgrades. Smaller steps above them keep
// steering controllable and boost consumption positive up to level 100.
export const MAX_TUNING_LEVEL = 100;
const units = (level = 0) => (level <= 3 ? level * 20 : 60 + level - 3);
export const tuningPower = (level) => units(level) / 20;
export const brakeBonus = (level) => units(level);
export const boostRecovery = (level) => (90 + units(level)) / 10;
export const boostDrain = (level) => (540 - 3 * units(level)) / 20;
export const linkSeconds = (level) => (100 + units(level)) / 100;
export const impactDamage = (damage, armor) =>
  Math.max(1, damage - tuningPower(armor));
