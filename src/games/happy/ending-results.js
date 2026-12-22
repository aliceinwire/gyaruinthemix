import { sceneForStage } from './itinerary.js';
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
  const height = RESULTS_BOTTOM - RESULTS_TOP;
  // Replace the masthead while results scroll. Both faces stay in the clear.
  ctx.fillStyle = '#160c29';
  ctx.fillRect(0, 0, 320, RESULTS_BOTTOM + 4);
  ctx.fillStyle = '#ff75bb';
  ctx.fillRect(0, 0, 320, 1);
  ctx.fillRect(0, RESULTS_BOTTOM + 3, 320, 1);
  ctx.beginPath();
  ctx.rect(10, RESULTS_TOP, 300, height);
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
    const title = {
      regionChampions: 'REGIONAL CHAMPIONS',
      rivalQueens: 'RIVAL QUEENS',
      perfectTour: 'PERFECT TOUR',
    }[game.endingTitle];
    centre(
      game.japan
        ? 'JAPAN TOUR / ' +
            sceneForStage(game.checkpoint, game.routeChoices).name
        : title || 'SUNSET RUN COMPLETE',
      12,
      20,
    );
    const value = String(Math.floor(game.score));
    const time = formatDuration(game.elapsed);
    for (const [caption, number, x] of [
      ['TOTAL TIME', time, 87],
      ['TOTAL SCORE', value, 233],
    ]) {
      const scale = number.length <= 11 ? 2 : 1;
      label(caption, x - caption.length * 3, 32, 10);
      label(number, x - number.length * 3 * scale, 49, 29, scale);
    }
  }
  ctx.restore();
}

export function drawScoreCard(canvas, scene, result, text) {
  const width = 320,
    panorama = 320,
    divider = 29 + panorama,
    totals = divider + (result.region ? 21 : 0),
    tableTop = totals + 67,
    rowHeight = 11;
  const missing = result.rows.some((row) => row.score === null);
  const bottom = tableTop + result.rows.length * rowHeight;
  const height = bottom + (missing ? 20 : 7);
  canvas.width = width * 4;
  canvas.height = height * 4;
  const ctx = canvas.getContext('2d');
  ctx.scale(4, 4);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#13081e';
  ctx.fillRect(0, 0, width, height);
  const textWidth = (word) => word.length * 6 - 1;
  const right = (word, edge, y, color, scale = 1) =>
    text(ctx, word, edge - textWidth(word) * scale, y, color, scale);
  const edge = width - 11;

  text(ctx, 'GYARUINTHEMIX', 11, 6, 20);
  text(ctx, 'HAPPY RETRO BOUNCE REACTOR', 11, 17, 9);
  right(result.city, edge, 6, 10);
  right(result.region ? 'JAPAN TOUR' : 'FINISH', edge, 17, 21);
  ctx.drawImage(scene, 0, 29, width, panorama);
  if (result.region) {
    ctx.fillStyle = '#ffafd5';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(result.ending, 11, divider + 17, width - 22);
  }
  ctx.fillStyle = '#dd3388';
  ctx.fillRect(0, 27, width, 2);
  ctx.fillRect(0, divider, width, 2);

  text(ctx, 'TOTAL SCORE', 11, totals + 9, 21);
  right('TOTAL TIME', edge, totals + 9, 10);
  const number = String(result.score);
  const scoreScale = Math.min(4, Math.floor(145 / textWidth(number)));
  const timeScale = Math.min(2, Math.floor(107 / textWidth(result.time)));
  text(
    ctx,
    number,
    11,
    totals + 34 - Math.floor((7 * scoreScale) / 2),
    29,
    scoreScale,
  );
  right(
    result.time,
    edge,
    totals + 34 - Math.floor((7 * timeScale) / 2),
    9,
    timeScale,
  );

  const scores = result.rows.map((row) =>
    row.score === null ? '--' : String(row.score),
  );
  const timeEdge = edge - Math.max(64, ...scores.map(textWidth)) - 12;
  ctx.fillStyle = '#35203d';
  ctx.fillRect(0, tableTop - 14, width, 14);
  text(ctx, 'CITY', 28, tableTop - 10, 9);
  right('TIME', timeEdge, tableTop - 10, 10);
  right('SCORE', edge, tableTop - 10, 21);
  result.rows.forEach((row, index) => {
    const y = tableTop + rowHeight * index;
    if (index % 2 === 0) {
      ctx.fillStyle = '#201328';
      ctx.fillRect(0, y, width, rowHeight);
    }
    const carry = row.name === 'EARLIER SAVE';
    if (!carry) text(ctx, String(index + 1).padStart(2, '0'), 10, y + 2, 15);
    text(ctx, row.name, 28, y + 2, carry ? 21 : 9);
    right(row.time, timeEdge, y + 2, 10);
    right(scores[index], edge, y + 2, 29);
  });
  ctx.fillStyle = '#dd3388';
  ctx.fillRect(0, bottom + 2, width, 1);
  if (missing) text(ctx, '--  SPLIT NOT RECORDED', 11, bottom + 8, 9);
}
