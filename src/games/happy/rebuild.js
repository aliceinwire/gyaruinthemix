import { MAX_TUNING_LEVEL } from './tuning.js';

export const REWARDS = {
  heartTune: 25,
  burstTune: 125,
  passTune: 50,
  landingTune: 150,
};
export const baseRanks = Object.freeze(
  Object.fromEntries(Object.keys(REWARDS).map((key) => [key, 0])),
);

export function applyRebuildBonus(run, perk) {
  const rank = run.build.ranks?.[perk];
  if (!rank || run.trial || run.control !== 'car') return;
  const meter =
    perk === 'heartTune' || perk === 'passTune' ? 'boost' : 'health';
  run[meter] = Math.min(100, run[meter] + rank);
  run.score += REWARDS[perk] * rank;
}

// Original saves contain the first two ranks. Reject incomplete original
// records and treat bonuses introduced later as unearned when absent.
export function readRanks(value) {
  if (!value) return baseRanks;
  try {
    const saved = JSON.parse(value);
    const { heartTune, burstTune, passTune = 0, landingTune = 0 } = saved;
    const ranks = { heartTune, burstTune, passTune, landingTune };
    if (
      Object.values(ranks).every((n) => Number.isSafeInteger(n) && n >= 0) &&
      Number.isSafeInteger(
        generationFor(ranks) * Math.max(...Object.values(REWARDS)),
      )
    )
      return ranks;
  } catch {}
  return baseRanks;
}

// Saving the ranks together advances exactly one generation in one write.
export const generationFor = (ranks) =>
  Object.values(ranks).reduce((generation, rank) => generation + rank, 3);

// Preserve the old level 1–3 thresholds and rebuild eligibility. Players
// can keep tuning the same generation for as long as they stay on Tour.
const milestone = (generation) =>
  6 + Math.max(0, Math.floor((generation - 3) / 2));
export const rebuildGoal = (generation) => 2 * milestone(generation);
export const partCap = (generation) =>
  Math.ceil(((MAX_TUNING_LEVEL - 1) * milestone(generation)) / 2);
export function tuningThresholds(generation) {
  const cost = milestone(generation);
  return [
    0,
    Math.ceil(cost / 6),
    ...Array.from({ length: MAX_TUNING_LEVEL - 1 }, (_, i) =>
      Math.ceil(((i + 1) * cost) / 2),
    ),
  ];
}
