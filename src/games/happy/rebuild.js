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

// A finish pays one more point each generation. Grow the part cost half as
// fast so later rebuilds take two city finishes, even with a new stamp.
export const THRESHOLDS = [0, 1, 3, 6];
export function tuningThresholds(generation) {
  if (generation < 5) return THRESHOLDS;
  const max = THRESHOLDS.at(-1) + Math.floor((generation - 3) / 2);
  return [0, Math.ceil(max / 6), Math.ceil(max / 2), max];
}
