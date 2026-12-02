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

export function drawScoreCard(canvas, scene, result, text) {
  // Design in the game's 320-pixel coordinate system and export at 3x.
  canvas.width = canvas.height = 960;
  const ctx = canvas.getContext('2d');
  ctx.scale(3, 3);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#13081e';
  ctx.fillRect(0, 0, 320, 320);

  const right = (word, y, color) =>
    text(ctx, word, 308 - (word.length * 6 - 1), y, color);
  text(ctx, 'GYARUINTHEMIX', 12, 7, 20);
  text(ctx, 'HAPPY RETRO BOUNCE REACTOR', 12, 19, 9);
  right(result.city, 7, 10);
  right(result.finished ? 'FINISH' : 'GAME OVER', 19, 21);
  // Keep the original proportions and the car and crew at the foot of the frame.
  ctx.drawImage(scene, 0, 51, 320, 224, 0, 32, 320, 224);
  ctx.fillStyle = '#dd3388';
  ctx.fillRect(0, 30, 320, 2);
  ctx.fillRect(0, 256, 320, 2);

  text(ctx, 'FINAL SCORE', 12, 266, 21);
  text(ctx, 'RUN TIME', 208, 266, 10);
  const number = String(result.score);
  const scoreScale = Math.min(5, Math.floor(184 / (number.length * 6 - 1)));
  text(ctx, number, 12, 296 - Math.floor((7 * scoreScale) / 2), 29, scoreScale);
  const timeScale = result.time.length <= 8 ? 2 : 1;
  text(
    ctx,
    result.time,
    208,
    296 - Math.floor((7 * timeScale) / 2),
    9,
    timeScale,
  );
  ctx.fillStyle = '#50354c';
  ctx.fillRect(196, 265, 1, 48);
}
