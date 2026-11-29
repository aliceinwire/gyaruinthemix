import * as canvasApi from './canvas.js';
const { createCanvas } = canvasApi;
const REAR_LAMPS = [
  [
    { x: 7, y: 18, w: 8, h: 4 },
    { x: 42, y: 18, w: 8, h: 4 },
  ],
  [
    { x: 18, y: 16, w: 8, h: 3 },
    { x: 47, y: 16, w: 7, h: 3 },
  ],
  [
    { x: 4, y: 17, w: 8, h: 3 },
    { x: 33, y: 17, w: 8, h: 3 },
  ],
];
function signalOn(t) {
  return Math.floor(t * 3) % 2 === 0;
}
function createVehicleLights(ctx, palette, sprites) {
  const masks = sprites.slice(0, 3).map((sprite, pose) => {
    const canvas = createCanvas(sprite.width, sprite.height),
      g = canvas.getContext('2d');
    g.drawImage(sprite, 0, 0);
    const rgba = g.getImageData(0, 0, sprite.width, sprite.height).data;
    return REAR_LAMPS[pose].map((rect) => {
      const image = createCanvas(sprite.width, sprite.height),
        paint = image.getContext('2d');
      for (let y = rect.y; y < rect.y + rect.h; y++)
        for (let x = rect.x; x < rect.x + rect.w; x++) {
          const i = (y * sprite.width + x) * 4,
            r = rgba[i],
            green = rgba[i + 1],
            b = rgba[i + 2];
          if (
            rgba[i + 3] < 96 ||
            r <= 100 ||
            green <= 30 ||
            green <= b * 0.85 ||
            r <= green * 1.05
          )
            continue;
          const core =
            x > rect.x + rect.w * 0.25 &&
            x < rect.x + rect.w * 0.75 &&
            y > rect.y;
          paint.fillStyle = palette[core ? 29 : 28];
          paint.fillRect(x, y, 1, 1);
        }
      return image;
    });
  });
  function draw(pose, side, t, box) {
    if (!side || !signalOn(t) || box.w <= 0 || box.h <= 0) return false;
    const image = masks[pose]?.[side < 0 ? 0 : 1];
    if (!image) return false;
    ctx.drawImage(
      image,
      Math.round(box.x),
      Math.round(box.y),
      Math.max(1, Math.round(box.w)),
      Math.max(1, Math.round(box.h)),
    );
    return true;
  }
  return { draw };
}
export { REAR_LAMPS, signalOn, createVehicleLights };
