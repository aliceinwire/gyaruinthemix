import { createCanvas } from './canvas.js';

// Keep the wheels, crew and lamp anchors of each pose; give the Sprint a
// teal body and a raised rear wing, including its parked and side views.
function sprintPose(original, wing, stripes) {
  const canvas = createCanvas(original.width, original.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(original, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    const [r, g, b] = rgba.subarray(i, i + 3);
    if (rgba[i + 3] && r > 65 && b > g * 1.15 && r > b * 1.2) {
      rgba[i] = Math.round(g * 0.7);
      rgba[i + 1] = Math.round(r * 0.89);
      rgba[i + 2] = Math.min(255, b + 54);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const [x, y, width] = wing;
  ctx.fillStyle = '#111122';
  ctx.fillRect(x + 2, y + 1, 2, 3);
  ctx.fillRect(x + width - 4, y + 1, 2, 3);
  ctx.fillRect(x, y, width, 2);
  ctx.fillStyle = '#9be4df';
  ctx.fillRect(x + 1, y, width - 2, 1);
  // Twin ivory stripes follow the deck or the flank in each camera view.
  ctx.fillStyle = '#ebeee1';
  for (const [left, top, w, h] of stripes) ctx.fillRect(left, top, w, h);
  return canvas;
}
export function sprintArt(art) {
  const wings = [
    [5, 11, 46],
    [13, 10, 39],
    [3, 11, 39],
    [1, 24, 13],
  ];
  const deckStripes = [
    [
      [19, 12, 3, 3],
      [24, 12, 2, 3],
    ],
    [
      [25, 11, 3, 3],
      [30, 11, 2, 3],
    ],
    [
      [16, 12, 3, 3],
      [21, 12, 2, 3],
    ],
    [
      [3, 31, 13, 1],
      [6, 33, 8, 1],
    ],
  ];
  return {
    cars: art.cars.map((sprite, i) =>
      sprintPose(sprite, wings[i], deckStripes[i]),
    ),
    sideCar: sprintPose(
      art.sideCar,
      [1, 4, 15],
      [
        [19, 13, 32, 1],
        [19, 15, 23, 1],
        [51, 12, 6, 1],
      ],
    ),
  };
}
