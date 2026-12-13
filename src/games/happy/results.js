import { SCENES, sceneForStage } from './itinerary.js';

const safe = (v) =>
  Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER;
const hundredthsOf = (seconds) => Math.floor(seconds * 100 + 1e-6);

// Subtract the displayed checkpoint clocks so city times add up to the race clock.
export function splitSeconds(start, end) {
  return (hundredthsOf(end) - hundredthsOf(start)) / 100;
}
export function restoreResults(save, checkpoint, elapsed, score) {
  const ledger = save?.ledger;
  if (
    ledger &&
    Array.isArray(ledger.cities) &&
    ledger.cities.length === checkpoint &&
    ledger.cities.every(
      (r, i) =>
        r === null ||
        (r.index === i && safe(r.score) && safe(r.time) && r.time >= 0),
    ) &&
    safe(ledger.startedAt) &&
    ledger.startedAt >= 0 &&
    ledger.startedAt <= elapsed &&
    safe(ledger.startScore) &&
    ledger.startScore >= 0 &&
    safe(ledger.earlierTime) &&
    ledger.earlierTime >= 0 &&
    safe(ledger.earlierScore) &&
    ledger.earlierScore >= 0 &&
    Math.abs(
      ledger.cities.reduce((n, r) => n + (r?.time || 0), ledger.earlierTime) -
        ledger.startedAt,
    ) < 0.02 &&
    ledger.cities.reduce((n, r) => n + (r?.score || 0), ledger.earlierScore) ===
      ledger.startScore
  ) {
    return { ...ledger, cities: ledger.cities.map((r) => r && { ...r }) };
  }
  return {
    cities: Array(checkpoint).fill(null),
    startedAt: elapsed,
    startScore: Math.floor(score),
    earlierTime: elapsed,
    earlierScore: Math.floor(score),
  };
}
export function currentCityResult(run) {
  const { name } = sceneForStage(run.checkpoint, run.routeChoices);
  if (run.status === 'finished' && run.ledger.cities[run.checkpoint])
    return {
      ...run.ledger.cities[run.checkpoint],
      name,
    };
  return {
    index: run.checkpoint,
    name,
    time: Math.max(0, run.elapsed - run.ledger.startedAt),
    score: Math.floor(run.score) - run.ledger.startScore,
  };
}
export function completeCity(run) {
  const result = currentCityResult(run);
  run.ledger.cities[run.checkpoint] = {
    index: result.index,
    time: result.time,
    score: result.score,
  };
  run.ledger.startedAt = run.elapsed;
  run.ledger.startScore = Math.floor(run.score);
  run.checkpointResult = { ...result, at: run.elapsed };
  return result;
}
export function resultsRows(run) {
  if (run.drive) {
    let total = 0;
    return run.drive.rows.map(({ name, score, time }) => {
      const start = total;
      total += time;
      return { name, score, time: splitSeconds(start, total) };
    });
  }
  let elapsed = run.ledger.earlierTime;
  const stages = run.japan
    ? SCENES.slice(run.japan.start, run.japan.length)
    : SCENES;
  const rows = stages.map(({ index }) => {
    const city = sceneForStage(index, run.routeChoices);
    const row = run.ledger.cities[index];
    if (!row) return { name: city.name, time: null, score: null };
    const start = elapsed;
    elapsed =
      run.status === 'finished' && index === run.checkpoint
        ? run.elapsed
        : start + row.time;
    return { ...row, name: city.name, time: splitSeconds(start, elapsed) };
  });
  if (run.ledger.earlierTime || run.ledger.earlierScore)
    rows.push({
      name: 'EARLIER SAVE',
      time: run.ledger.earlierTime,
      score: run.ledger.earlierScore,
    });
  return rows;
}
export function finalScore(run) {
  return Math.floor(
    run.status === 'crashed'
      ? (run.crash?.scoreAtImpact ?? run.score)
      : run.score,
  );
}
export function formatDuration(seconds) {
  if (!safe(seconds) || seconds < 0) return '--:--.--';
  const hundredths = hundredthsOf(seconds),
    minutes = Math.floor(hundredths / 6000),
    secs = Math.floor(hundredths / 100) % 60,
    fraction = hundredths % 100;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(fraction).padStart(2, '0')}`;
}
export const ENDING_DELAY = 3,
  ENDING_GAP = 2,
  SCROLL_SPEED = 12,
  RESULTS_TOP = 48,
  RESULTS_BOTTOM = 239,
  RESULT_ROW = 16;
export function endingPresentation(age, rowCount) {
  const duration =
      (RESULTS_BOTTOM -
        RESULTS_TOP +
        36 +
        Math.max(0, rowCount - 1) * RESULT_ROW +
        8) /
      SCROLL_SPEED,
    scrollEnd = ENDING_DELAY + duration;
  return {
    phase:
      age < ENDING_DELAY
        ? 'scene'
        : age < scrollEnd
          ? 'cities'
          : age < scrollEnd + ENDING_GAP
            ? 'gap'
            : 'total',
    y: RESULTS_BOTTOM - Math.max(0, age - ENDING_DELAY) * SCROLL_SPEED,
    totalAt: scrollEnd + ENDING_GAP,
  };
}
