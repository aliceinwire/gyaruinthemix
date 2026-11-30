import atlas from './sprites.json' with { type: 'json' };
import { createCanvas } from './canvas.js';

let pending;
export function assets() {
  const load = (src) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Artwork unavailable'));
      image.src = src;
    });
  pending ??= Promise.all([
    load('/game/art/sprites.png'),
    load('/game/art/landmarks.png'),
  ])
    .then(([image, landmarkSheet]) => {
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
      return {
        ...Object.fromEntries(
          Object.entries(atlas).map(([key, value]) => [
            key,
            Array.isArray(value) ? value.map(sprite) : sprite(value),
          ]),
        ),
        landmarkSheet,
      };
    })
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}
