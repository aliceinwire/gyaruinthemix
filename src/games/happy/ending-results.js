import {
  resultsRows,
  endingPresentation,
  formatDuration,
  RESULTS_TOP,
  RESULTS_BOTTOM,
  RESULT_ROW,
} from './results.js';

export function drawEndingResults(ctx, game, text) {
  if (game.status !== 'finished' || !game.showEndingResults) return;
  const rows = resultsRows(game),
    presentation = endingPresentation(game.endingElapsed, rows.length);
  if (presentation.phase === 'scene' || presentation.phase === 'gap') return;
  const label = (value, x, y, color = 9, scale = 1) => {
    text(ctx, value, Math.round(x) + 1, Math.round(y) + 1, 0, scale);
    text(ctx, value, Math.round(x), Math.round(y), color, scale);
  };
  const centre = (value, y, color, scale = 1) =>
    label(value, (320 - value.length * 6 * scale) / 2, y, color, scale);
  ctx.save();
  ctx.beginPath();
  ctx.rect(10, RESULTS_TOP, 300, RESULTS_BOTTOM - RESULTS_TOP);
  ctx.clip();
  if (presentation.phase === 'cities') {
    const y = Math.floor(presentation.y);
    centre('CITY RESULTS', y, 20);
    label('CITY', 18, y + 20, 10);
    label('TIME', 133, y + 20, 10);
    label('SCORE', 272, y + 20, 10);
    rows.forEach((row, index) => {
      const at = y + 36 + index * RESULT_ROW,
        score = row.score === null ? '--' : String(row.score);
      label(row.name, 18, at);
      label(formatDuration(row.time), 133, at, 9);
      label(score, 302 - score.length * 6, at, 29);
    });
  } else {
    centre('SUNSET RUN COMPLETE', 66, 20);
    centre('TOTAL TIME', 101, 10);
    centre(formatDuration(game.elapsed), 118, 29, 2);
    centre('TOTAL SCORE', 160, 10);
    const value = String(Math.floor(game.score)),
      scale = value.length <= 11 ? 2 : 1;
    centre(value, 177, 29, scale);
  }
  ctx.restore();
}
