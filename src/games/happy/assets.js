import atlas from './sprites.json' with { type: 'json' };
import { createCanvas } from './canvas.js';
import { LANDMARK_SHEETS } from './landmark-art.js';
import { CITY_ART_SHEETS } from './city-art.js';
import { CRASH_ART } from './crash-characters.js';
import { RIVALS } from './rival-roster.js';

let pending;
export const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Artwork unavailable'));
    image.src = src;
  });
export function assets() {
  pending ??= Promise.all([
    loadImage('/game/art/sprites.png'),
    loadImage(CRASH_ART.src),
    loadImage('/game/art/arrival-crew.webp').catch(() => null),
    Promise.all(
      RIVALS.map(({ id }) => loadImage('/game/art/' + id + '-roadster.png')),
    ),
    loadImage('/game/art/japan-souvenirs.png'),
    // The crossing has a painted fallback if this sheet is unavailable.
    loadImage('/game/art/japan-crossings.png').catch(() => null),
    ...LANDMARK_SHEETS.map((sheet) => loadImage(sheet.src)),
    ...CITY_ART_SHEETS.map((sheet) => loadImage(sheet.src)),
    loadImage('/game/art/vegetation.png'),
  ])
    .then(([image, crashSheet, duo, cars, souvenirs, crossings, ...sheets]) => {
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
        crashSheet,
        arrivalCrew: duo,
        souvenirs,
        crossings,
        rivalCars: Object.fromEntries(RIVALS.map(({ id }, i) => [id, cars[i]])),
        landmarkSheets: sheets.slice(0, LANDMARK_SHEETS.length),
        citySheets: sheets.slice(
          LANDMARK_SHEETS.length,
          LANDMARK_SHEETS.length + CITY_ART_SHEETS.length,
        ),
        vegetationSheet: sheets.at(-1),
      };
    })
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}
