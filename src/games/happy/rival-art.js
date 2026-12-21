import { createCanvas } from './canvas.js';
import { finishes } from './rival-finish.js';
import { CHALLENGERS } from './rival-roster.js';

// Draw the loose ends over the open cockpit in the sprite's own pixel grid.
// The fixed hairline, seats, wheels and contact footprint never move.
export function drawLooseHair(ctx, id, sway) {
  if (!sway) return;
  const side = Math.sign(sway);
  const swing = Math.abs(sway);
  function strand(x, y, offsets, width, shade, light, shine) {
    for (const [i, dx] of offsets.entries()) {
      const left = x + side * Math.round((dx * swing) / 2);
      const w = Math.min(width, offsets.length - i);
      ctx.fillStyle =
        id === 'miki' ? '#602f19' : id === 'aya' ? '#351414' : '#101024';
      ctx.fillRect(left - 1, y + i, w + 2, 2);
      ctx.fillStyle = shade;
      ctx.fillRect(left, y + i, w, 1);
      ctx.fillStyle = i % 5 < 2 ? shine : light;
      ctx.fillRect(left + Math.floor(w / 3), y + i, Math.ceil(w / 2), 1);
    }
  }
  if (finishes[id]) {
    const { hair } = finishes[id];
    const cx = Math.round(CHALLENGERS.find((r) => r.id === id).width * 0.66);
    const lock =
      id === 'nao'
        ? [0, 1, 1, 2, 3, 4]
        : id === 'rei'
          ? [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5]
          : [0, 1, 2, 3, 3, 2, 1, 2, 3, 4, 4];
    strand(cx + (side > 0 ? 3 : -6), 8, lock, 3, ...hair);
    strand(cx - 2, 10, lock.slice(0, 8), 3, ...hair);
  } else if (id === 'miki') {
    const gold = ['#a36840', '#e6bb95', '#fff0cf'];
    const curl = [0, 1, 2, 3, 3, 2, 2, 3, 4, 5, 5, 4];
    strand(side > 0 ? 42 : 30, 8, curl, 4, ...gold);
    strand(36, 10, [0, 0, 1, 1, 2, 3, 3, 2, 1], 4, ...gold);
  } else if (id === 'aya') {
    const ponytail = [0, 1, 2, 4, 6, 7, 8, 9, 9, 9, 8, 8, 9, 10, 12];
    strand(29, 6, ponytail, 6, '#552510', '#aa5825', '#ec9f5b');
    strand(31, 6, [0, 1, 2, 4, 6, 7, 8, 9], 3, '#045864', '#12bfbb', '#96fff0');
  } else if (id === 'rin') {
    const tip = [0, 0, 1, 1, 2, 3, 4, 5];
    strand(side > 0 ? 46 : 33, 10, tip, 3, '#151120', '#302b44', '#574761');
    strand(
      side > 0 ? 44 : 36,
      5,
      [0, 0, 1, 2, 2, 3, 4, 5, 5, 6],
      2,
      '#95521b',
      '#ffbd19',
      '#fff5a8',
    );
  }
}

export function rivalFrames(sprites) {
  const frames = new Map();
  return (id, sway) => {
    const source = sprites[id];
    if (!sway) return source;
    const key = id + sway;
    if (!frames.has(key)) {
      const frame = createCanvas(source.width, source.height);
      const ctx = frame.getContext('2d');
      ctx.drawImage(source, 0, 0);
      drawLooseHair(ctx, id, sway);
      frames.set(key, frame);
    }
    return frames.get(key);
  };
}
