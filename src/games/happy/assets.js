import atlas from './sprites.json' with { type: 'json' };
import { createCanvas } from './canvas.js';

let pending;
export function assets() {
  pending ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      function sprite(entry) {
        const canvas = createCanvas(entry.width, entry.height);
        canvas
          .getContext('2d')
          .drawImage(
            image,
            entry.x,
            entry.y,
            entry.width,
            entry.height,
            0,
            0,
            entry.width,
            entry.height,
          );
        return entry.anchorX === undefined
          ? canvas
          : {
              image: canvas,
              anchorX: entry.anchorX,
              anchorY: entry.anchorY,
            };
      }
      resolve(
        Object.fromEntries(
          Object.entries(atlas).map(([key, value]) => [
            key,
            Array.isArray(value) ? value.map(sprite) : sprite(value),
          ]),
        ),
      );
    };
    image.onerror = () => {
      pending = null;
      reject(new Error('Artwork unavailable'));
    };
    image.src = '/game-happy/art/sprites.png';
  });
  return pending;
}
