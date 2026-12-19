export const REWARDS = { heartTune: 25, burstTune: 125 };

export function applyRebuildBonus(run, perk) {
  const rank = run.build.ranks?.[perk];
  if (!rank || run.trial || run.control !== 'car') return;
  const meter = perk === 'heartTune' ? 'boost' : 'health';
  run[meter] = Math.min(100, run[meter] + rank);
  run.score += REWARDS[perk] * rank;
}

// Only the two permanent ranks need to be saved. Their sum also identifies
// the current generation, so a single storage write advances the car.
export function readRanks(value) {
  try {
    const { heartTune, burstTune } = JSON.parse(value ?? '{}');
    if (
      Number.isSafeInteger(heartTune) &&
      heartTune >= 0 &&
      Number.isSafeInteger(burstTune) &&
      burstTune >= 0 &&
      Number.isSafeInteger((heartTune + burstTune + 3) * REWARDS.burstTune)
    )
      return { heartTune, burstTune };
  } catch {}
  return { heartTune: 0, burstTune: 0 };
}

// A finish pays one more point each generation. Grow the part cost half as
// fast so later builds take two city finishes, even with a new stamp.
export const THRESHOLDS = [0, 1, 3, 6];
export function tuningThresholds(generation) {
  if (generation < 5) return THRESHOLDS;
  const max = THRESHOLDS.at(-1) + Math.floor((generation - 3) / 2);
  return [0, Math.ceil(max / 6), Math.ceil(max / 2), max];
}
