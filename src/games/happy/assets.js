import atlas from './sprites.json' with { type: 'json' };
import { createCanvas } from './canvas.js';
import { LANDMARK_SHEETS } from './landmark-art.js';
import { CITY_ART_SHEETS } from './city-art.js';
import { CRASH_ART } from './crash-characters.js';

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
    load(CRASH_ART.src),
    load('/game/art/miki-roadster.png'),
    load('/game/art/aya-roadster.png'),
    load('/game/art/rin-roadster.png'),
    load('/game/art/japan-souvenirs.png'),
    // The crossing has a painted fallback if this sheet is unavailable.
    load('/game/art/japan-crossings.png').catch(() => null),
    ...LANDMARK_SHEETS.map((sheet) => load(sheet.src)),
    ...CITY_ART_SHEETS.map((sheet) => load(sheet.src)),
    load('/game/art/vegetation.png'),
  ])
    .then(
      ([
        image,
        crashSheet,
        miki,
        aya,
        rin,
        souvenirs,
        crossings,
        ...sheets
      ]) => {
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
          souvenirs,
          crossings,
          rivalCars: { miki, aya, rin },
          landmarkSheets: sheets.slice(0, LANDMARK_SHEETS.length),
          citySheets: sheets.slice(
            LANDMARK_SHEETS.length,
            LANDMARK_SHEETS.length + CITY_ART_SHEETS.length,
          ),
          vegetationSheet: sheets.at(-1),
        };
      },
    )
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}
