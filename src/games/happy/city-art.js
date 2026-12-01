import { createCanvas } from './canvas.js';
import { cityProfile } from './city-profiles.js';

export const CITY_SHEETS = [
  {
    src: '/game/art/streets-tokyo-bay.png',
    cities: [
      'NAKANO',
      'SHINJUKU',
      'SHIBUYA',
      'KAWASAKI',
      'YOKOHAMA',
      'FUJISAWA',
    ],
  },
  {
    src: '/game/art/streets-kanagawa-suruga.png',
    cities: ['ATSUGI', 'ODAWARA', 'HAKONE', 'MISHIMA', 'NUMAZU', 'SHIZUOKA'],
  },
  {
    src: '/game/art/streets-tokai-kansai.png',
    cities: ['FUJIEDA', 'HAMAMATSU', 'TOYOHASHI', 'NAGOYA', 'OTSU', 'KYOTO'],
  },
  {
    src: '/game/art/streets-osaka-chugoku.png',
    cities: ['OSAKA', 'KOBE', 'HIMEJI', 'OKAYAMA', 'FUKUYAMA', 'HIROSHIMA'],
  },
  {
    src: '/game/art/streets-yamaguchi-fukuoka.png',
    cities: [
      'IWAKUNI',
      'YAMAGUCHI',
      'SHIMONOSEKI',
      'KITAKYUSHU',
      'FUKUOKA',
      'KURUME',
    ],
  },
  {
    src: '/game/art/streets-southern-islands.png',
    cities: ['KUMAMOTO', 'KAGOSHIMA', 'NAHA', 'ISHIGAKI'],
  },
];

export function createCityBuildings(sheets) {
  const sprites = new Array(102);
  for (let sheetIndex = 0; sheetIndex < CITY_SHEETS.length; sheetIndex++) {
    const layout = CITY_SHEETS[sheetIndex],
      image = sheets[sheetIndex];
    if (!image?.width || !image?.height)
      throw new Error(`Artwork unavailable: ${layout.src}`);
    const width = image.width / layout.cities.length,
      height = image.height / 3;
    layout.cities.forEach((city, column) => {
      for (let variant = 0; variant < 3; variant++) {
        const canvas = createCanvas(160, 192),
          g = canvas.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(
          image,
          column * width,
          variant * height,
          width,
          height,
          0,
          16,
          160,
          160,
        );
        const pixels = g.getImageData(0, 0, 160, 192).data;
        let left = 160,
          right = -1,
          top = 192,
          bottom = -1;
        for (let y = 0; y < 192; y++)
          for (let x = 0; x < 160; x++)
            if (pixels[(y * 160 + x) * 4 + 3] >= 128) {
              left = Math.min(left, x);
              right = Math.max(right, x);
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
            }
        if (right < left)
          throw new Error(`Empty city artwork: ${city}/${variant}`);
        const cropped = createCanvas(right - left + 3, bottom - top + 3);
        cropped.referenceWidth = 160;
        cropped
          .getContext('2d')
          .drawImage(
            canvas,
            left,
            top,
            right - left + 1,
            bottom - top + 1,
            1,
            1,
            right - left + 1,
            bottom - top + 1,
          );
        sprites[cityProfile(city).index * 3 + variant] = cropped;
      }
    });
  }
  return sprites;
}
