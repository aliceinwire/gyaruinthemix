import { createCanvas } from './canvas.js';
import { CITY_PROFILES, cityProfile } from './city-profiles.js';
import {
  buildingVariant,
  buildingKind,
  buildingSize,
  sceneryNoise,
  skylineBuildings,
} from './building-layout.js';

export const VEGETATION_KINDS = [
  'cedar',
  'pine',
  'palm',
  'fukugi',
  'ginkgo',
  'willow',
  'maple',
  'cherry',
  'camphor',
  'zelkova',
  'plane',
  'plum',
  'camellia',
  'wisteria',
  'hibiscus',
  'rose',
];

export function createCityScenery(palette, vegetation) {
  if (!vegetation?.width || !vegetation?.height)
    throw new Error('Vegetation artwork unavailable');
  return Object.values(CITY_PROFILES).flatMap((city) => {
    const sprites = [];
    for (let variant = 0; variant < 3; variant++) {
      const canvas = createCanvas(160, 190),
        g = canvas.getContext('2d');
      let seed = 107 + city.index * 7919 + variant * 17;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const rect = (x, y, w, h, c) => {
        g.fillStyle = palette[c];
        g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };
      const poly = (points, c) => {
        g.fillStyle = palette[c];
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fill();
      };
      const branch = (a, b, w, c) => {
        g.strokeStyle = palette[c];
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(...a);
        g.lineTo(...b);
        g.stroke();
      };
      const leaf = (x, y, r, c) => {
        poly(
          [
            [x - r, y],
            [x - r * 0.8, y - r * 0.5],
            [x - r * 0.2, y - r * 0.75],
            [x + r * 0.6, y - r * 0.6],
            [x + r, y - r * 0.1],
            [x + r * 0.75, y + r * 0.4],
            [x - r * 0.5, y + r * 0.5],
          ],
          c,
        );
        g.save();
        g.clip();
        const shades =
          c >= 40 && c <= 47
            ? [40, 41, 42, 43, 44]
            : c >= 23 && c <= 27
              ? [23, 24, 25, 26]
              : [16, 62, 63, 21, 22];
        for (let i = 0; i < 45; i++) {
          const dx = (random() * 2 - 1) * r,
            dy = (random() * 1.3 - 0.75) * r,
            light = Math.max(0, Math.min(4, Math.floor(2 - dx / r - dy / r)));
          rect(
            x + dx,
            y + dy,
            1 + random() * 4,
            1 + random() * 2,
            shades[Math.min(shades.length - 1, light)],
          );
        }
        g.restore();
      };
      if (variant === 0) {
        const tile = VEGETATION_KINDS.indexOf(city.vegetation),
          width = vegetation.width / 4,
          height = vegetation.height / 4;
        if (tile < 0) throw new Error(`Unknown vegetation: ${city.vegetation}`);
        g.imageSmoothingEnabled = false;
        g.drawImage(
          vegetation,
          (tile % 4) * width,
          Math.floor(tile / 4) * height,
          width,
          height,
          0,
          16,
          160,
          160,
        );
      } else if (variant === 1) {
        const treatment = city.treatment;
        if (treatment === 'industrial') {
          rect(21, 130, 119, 44, 35);
          rect(27, 136, 108, 27, 34);
          for (let x = 30; x < 137; x += 19) {
            rect(x, 112, 8, 55, 36);
            rect(x - 2, 126, 12, 5, 38);
          }
        } else if (treatment === 'brewery') {
          for (const [x, y] of [
            [37, 144],
            [69, 136],
            [101, 144],
          ]) {
            rect(x, y, 24, 36, 59);
            rect(x + 2, y, 20, 3, 61);
            rect(x, y + 11, 24, 3, 35);
            rect(x, y + 27, 24, 3, 35);
          }
        } else if (treatment === 'onsen') {
          rect(41, 171, 78, 10, 37);
          poly(
            [
              [64, 168],
              [66, 129],
              [82, 116],
              [100, 129],
              [107, 168],
            ],
            38,
          );
          poly(
            [
              [67, 130],
              [65, 107],
              [77, 117],
              [89, 109],
              [97, 132],
            ],
            39,
          );
          rect(72, 128, 3, 3, 1);
          rect(91, 128, 3, 3, 1);
          poly(
            [
              [101, 160],
              [126, 143],
              [124, 165],
              [110, 174],
            ],
            38,
          );
        } else if (treatment === 'pottery') {
          for (const [x, y, h, c] of [
            [24, 147, 28, 50],
            [62, 135, 40, 24],
            [105, 149, 26, 51],
          ]) {
            poly(
              [
                [x, y + 4],
                [x + 8, y],
                [x + 23, y + 4],
                [x + 27, y + h - 5],
                [x + 21, y + h],
                [x + 4, y + h],
                [x, y + h - 5],
              ],
              c,
            );
            rect(x + 7, y, 14, 3, 38);
            rect(x + 3, y + 12, 22, 2, 37);
          }
        } else {
          const coral = treatment === 'coral',
            stone = [
              'castle',
              'whitewall',
              'stone-tram',
              'basalt-tram',
              'riverstone',
              'mountain',
            ].includes(treatment);
          const base = coral ? 38 : stone ? 35 : 59,
            light = coral ? 39 : stone ? 37 : 60;
          rect(15, 142, 130, 37, base);
          rect(12, 138, 136, 6, light);
          for (let row = 0; row < 3; row++)
            for (let x = 15 + (row % 2) * 13; x < 145; x += 26) {
              rect(x, 145 + row * 10, 23, 1, stone ? 34 : 58);
              rect(x + 23, 145 + row * 10, 1, 8, stone ? 34 : 58);
            }
          for (let i = 0; i < 13; i++)
            leaf(20 + i * 10, 136 + Math.sin(i) * 4, 8, 40 + (i % 5));
          if (
            treatment === 'arcade' ||
            treatment === 'neon' ||
            treatment === 'yatai'
          )
            for (let x = 26; x < 144; x += 29) {
              rect(x, 129, 15, 8, city.index % 2 ? 20 : 10);
              rect(x + 3, 126, 9, 3, 29);
            }
        }
      } else {
        const ornate = [
            'brick',
            'settlement',
            'retroport',
            'portstone',
            'historic',
            'posttown',
          ].includes(city.treatment),
          modern = [
            'boulevard',
            'scramble',
            'neon',
            'avenue-tram',
            'granite',
            'arcade',
          ].includes(city.treatment),
          seaside = [
            'cycle',
            'coral',
            'lakeside',
            'harbor',
            'straits',
          ].includes(city.treatment);
        if (seaside) {
          rect(65, 129, 30, 48, 37);
          rect(67, 132, 26, 9, 39);
          rect(65, 165, 30, 4, 53);
        } else {
          rect(76, 42, 7, 138, ornate ? 2 : 35);
          rect(66, 175, 27, 7, 36);
          const top = modern ? 27 : 43;
          if (modern) {
            rect(76, top, 7, 29, 35);
            rect(76, top, 32, 6, 36);
            rect(84, top + 6, 23, 4, 51);
          } else if (ornate) {
            branch([80, 61], [57, 42], 3, 2);
            branch([80, 61], [103, 42], 3, 2);
            for (const x of [44, 92]) {
              rect(x, 30, 22, 27, 2);
              rect(x + 4, 34, 14, 16, 61);
              rect(x + 7, 35, 7, 15, 29);
              poly(
                [
                  [x - 4, 30],
                  [x + 11, 18],
                  [x + 26, 30],
                ],
                35,
              );
            }
          } else {
            rect(60, 38, 40, 43, 58);
            rect(64, 43, 32, 28, 38);
            rect(71, 43, 3, 28, 59);
            rect(86, 43, 3, 28, 59);
            poly(
              [
                [54, 38],
                [79, 24],
                [107, 38],
              ],
              35,
            );
            rect(57, 78, 47, 5, 35);
          }
        }
      }
      const pixels = g.getImageData(0, 0, 160, 190).data;
      let bottom = 189;
      while (
        bottom > 0 &&
        !pixels
          .subarray(bottom * 160 * 4, (bottom + 1) * 160 * 4)
          .some((v, i) => i % 4 === 3 && v > 128)
      )
        bottom--;
      const grounded = createCanvas(160, Math.min(190, bottom + 2));
      grounded.referenceWidth = 160;
      grounded.getContext('2d').drawImage(canvas, 0, 0);
      sprites.push(grounded);
    }
    return sprites;
  });
}

export function createCityBackdrops(buildings, palette) {
  return Object.values(CITY_PROFILES).map((city) => {
    const canvas = createCanvas(480, 120),
      g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = palette[[54, 46, 41][layer]];
      g.beginPath();
      g.moveTo(0, 120);
      for (let x = 0; x <= 480; x += 8) {
        const u = (x / 480) * 4,
          i = Math.min(3, Math.floor(u)),
          f = u - i,
          ridge = city.ridge[i] * (1 - f) + city.ridge[i + 1] * f,
          height =
            (ridge + Math.sin(x * 0.035 + city.index) * 5) *
            (0.55 + layer * 0.18);
        g.lineTo(x, 110 - height + layer * 10);
      }
      g.lineTo(480, 120);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 0.55;
    for (const { variant, x, height, baseline } of skylineBuildings(
      city.name,
    )) {
      const sprite = buildings[buildingKind(city.name, variant)],
        width = (sprite.width * height) / sprite.height;
      g.drawImage(sprite, x, baseline - height, width, height);
    }
    g.globalAlpha = 1;
    return canvas;
  });
}

export function portCityProp(name, ordinal, row) {
  const city = cityProfile(name),
    seed = city.index * 10739 + ordinal * 1399 + row * 2371,
    building = sceneryNoise(seed + 1) > 0.2,
    variant = buildingVariant(name, ordinal, 0, row);
  return {
    family: building ? 'cityBuildings' : 'cityScenery',
    kind: building ? buildingKind(name, variant) : city.index * 3,
    width: building ? buildingSize(name, variant) / 6 : 24,
    jitterX: (sceneryNoise(seed + 5) - 0.5) * 14,
    jitterZ: (sceneryNoise(seed + 7) - 0.5) * 24,
    city: name,
  };
}
